/*
 * Just enough JavaScript to find where a value ends. Bundlers write a module of the app next to the next one in the same file,
 * so this is what keeps them apart.
 */

type PartKind = "comment" | "mark" | "pattern" | "space" | "string" | "template" | "word"

/** What a bracket holds. It decides whether a slash after it divides, or starts a regular expression. */
type Bracket = "block" | "condition" | "group" | "insert" | "list" | "object"

const CLOSED_BY: Readonly<Record<")" | "]" | "}", readonly Bracket[]>> = {
  ")": ["condition", "group"],
  "]": ["list"],
  "}": ["block", "object"]
}

interface Reader {
  /** The brackets that are open, from the outside in, each with the question marks that still need their colon. */
  open: { bracket: Bracket; questions: number }[]
  /** The last word or mark. A quote stands for any text or pattern, and a letter for the name of a property. */
  last: string
  /** The last bracket that closed. */
  closed: Bracket
}

/** A number, which can have a dot at its end, or a word. */
const WORD = /\.?\d[\w.]*|[\p{ID_Continue}$\u200c\u200d]+/uy
const SPACE = /\s+/y
const FLAGS = /[a-z]*/y
const MARK = /=>|\+\+|--|\.\.\.|\?\?|\?\.(?!\d)|[^]/uy

/** What each of the first 128 characters starts, apart from those that depend on what is around them. */
const STARTS = Array.from({ length: 128 }, (_, code): PartKind | null => {
  const character = String.fromCharCode(code)

  if ("/`}\"'.".includes(character)) {
    return null
  }

  if (/\s/.test(character)) {
    return "space"
  }

  return /[\w$]/.test(character) ? "word" : "mark"
})

const BEFORE_CONDITION = new Set(["if", "while", "for", "with"])

/** Words with a value after them. A slash then starts a regular expression, and a brace an object. */
const BEFORE_VALUE = new Set(
  "await case delete do else extends in instanceof new return throw typeof void yield".split(" ")
)

const BEFORE_BLOCK = new Set(["", ")", ";", "{", "}", "=>", "]", '"', "do", "else"])

/** Other words with an object after them. `of` can also be a short name that a minifier made up. */
const BEFORE_OBJECT = new Set(["const", "default", "export", "import", "let", "of", "var"])

/**
 * Finds where a value ends: at the next comma, semicolon, or closing bracket that isn't inside it. Returns null for text that
 * doesn't seem to be JavaScript.
 */
export function findEndOfValue(text: string, start: number): number | null {
  const reader: Reader = { open: [], last: "", closed: "group" }
  let index = start

  while (index < text.length) {
    const kind = nameKind(text, index, reader)

    if (kind === "mark" && reader.open.length === 0 && ",;)]}".includes(text[index]!)) {
      return index
    }

    const end = readPart(reader, text, index, kind)

    if (end === null) {
      return null
    }

    index = end
  }

  return reader.open.length === 0 ? index : null
}

/** Finds the regular expressions in a script. Returns null for text that doesn't seem to be JavaScript. */
export function findPatterns(text: string): RegExp[] | null {
  const reader: Reader = { open: [], last: "", closed: "group" }
  const patterns: RegExp[] = []
  let index = 0

  while (index < text.length) {
    const kind = nameKind(text, index, reader)
    const end = readPart(reader, text, index, kind)

    if (end === null) {
      return null
    }

    if (kind === "pattern") {
      FLAGS.lastIndex = end
      const flags = FLAGS.exec(text)?.[0] ?? ""

      try {
        // With these two, a pattern starts where its last match ended.
        patterns.push(new RegExp(text.slice(index + 1, end - 1), flags.replaceAll(/[gy]/g, "")))
      } catch {
        return null
      }
    }

    index = end
  }

  return reader.open.length === 0 ? patterns : null
}

/** Skips spaces and comments. */
export function findNextCode(text: string, start: number): number {
  let index = start

  for (;;) {
    SPACE.lastIndex = index

    if (SPACE.test(text)) {
      index = SPACE.lastIndex
    }

    const end = isComment(text, index) ? findEndOfComment(text, index) : null

    if (end === null) {
      return index
    }

    index = end
  }
}

function isComment(text: string, index: number): boolean {
  return text[index] === "/" && (text[index + 1] === "*" || text[index + 1] === "/")
}

function nameKind(text: string, index: number, { open, last, closed }: Reader): PartKind {
  // Almost every part starts with one of these, and a script has millions of parts.
  const start = STARTS[text.charCodeAt(index)]

  if (start) {
    return start
  }

  const character = text[index]!

  if (isComment(text, index)) {
    return "comment"
  }

  if (character === "/") {
    return isValueNext(last, closed) ? "pattern" : "mark"
  }

  if (character === "`" || (character === "}" && open.at(-1)?.bracket === "insert")) {
    return "template"
  }

  if (character === '"' || character === "'") {
    return "string"
  }

  if (/\s/.test(character)) {
    return "space"
  }

  WORD.lastIndex = index

  return WORD.test(text) ? "word" : "mark"
}

function findEndOfPart(text: string, start: number, kind: PartKind): number | null {
  switch (kind) {
    case "comment":
      return findEndOfComment(text, start)
    case "pattern":
      return findEndOfPattern(text, start)
    case "string":
      return findEndOfString(text, start)
    case "template":
      return findEndOfTemplateText(text, start + 1)
    case "word":
      return findEndOfWord(text, start)
    case "mark":
    case "space": {
      const pattern = kind === "mark" ? MARK : SPACE
      pattern.lastIndex = start
      pattern.test(text)

      return pattern.lastIndex
    }
  }
}

/** Reads one part, and returns where it ends. Returns null when it doesn't fit there. */
function readPart(reader: Reader, text: string, start: number, kind: PartKind): number | null {
  const end = findEndOfPart(text, start, kind)

  return end !== null && moveOn(reader, kind, text.slice(start, end)) ? end : null
}

/** Remembers a part that was read. Returns false if it closes a bracket of another kind than the last one that opened. */
function moveOn(reader: Reader, kind: PartKind, part: string): boolean {
  const { open, last } = reader

  if (kind === "comment" || kind === "space") {
    return true
  }

  if (kind === "string" || kind === "pattern") {
    reader.last = '"'

    return true
  }

  if (kind === "template") {
    if (part.startsWith("}")) {
      open.pop()
    }

    const isInsertNext = part.endsWith("${")

    if (isInsertNext) {
      open.push({ bracket: "insert", questions: 0 })
    }

    reader.last = isInsertNext ? "(" : '"'

    return true
  }

  if (kind === "word") {
    // `for await (…)` is a condition, like `for (…)`.
    if (last !== "for" || part !== "await") {
      reader.last = [".", "?.", "#"].includes(last) ? "a" : part
    }

    return true
  }

  reader.last = part
  const inside = open.at(-1)

  if (part === "?" && inside) {
    inside.questions += 1
  } else if (part === ":" && inside) {
    if (inside.questions > 0) {
      inside.questions -= 1
    } else if (inside.bracket === "block") {
      // It ends `case 1`, `default`, or the name of a loop, and a new statement starts.
      reader.last = ";"
    }
  } else if (part === "(") {
    open.push({ bracket: BEFORE_CONDITION.has(last) ? "condition" : "group", questions: 0 })
  } else if (part === "[") {
    open.push({ bracket: "list", questions: 0 })
  } else if (part === "{") {
    open.push({ bracket: isBlockNext(last) ? "block" : "object", questions: 0 })
  } else if (part === ")" || part === "]" || part === "}") {
    const closed = open.pop()?.bracket

    if (closed === undefined || !CLOSED_BY[part].includes(closed)) {
      return false
    }

    reader.closed = closed
  }

  return true
}

/** Whether a brace starts a block, a function, or a class, and not an object. */
function isBlockNext(last: string): boolean {
  return BEFORE_BLOCK.has(last) || (isWord(last) && !BEFORE_VALUE.has(last) && !BEFORE_OBJECT.has(last))
}

/** Whether a value comes next, and not an operator. */
function isValueNext(last: string, closed: Bracket): boolean {
  if (last === ")") {
    return closed === "condition"
  }

  // Nobody divides a function or a class, so a new statement starts here.
  if (last === "}") {
    return closed === "block"
  }

  if (isWord(last)) {
    return BEFORE_VALUE.has(last)
  }

  return !['"', "]", "++", "--"].includes(last)
}

function isWord(part: string): boolean {
  return /^[\p{ID_Continue}$.]*[\p{ID_Continue}$]/u.test(part)
}

function findEndOfWord(text: string, start: number): number {
  let end = start

  while (STARTS[text.charCodeAt(end)] === "word") {
    end += 1
  }

  // A number can have dots, and other languages have more letters.
  if (end > start && text.charCodeAt(end) < STARTS.length && !/\d/.test(text[start]!)) {
    return end
  }

  WORD.lastIndex = start
  WORD.test(text)

  return WORD.lastIndex
}

function findEndOfComment(text: string, start: number): number | null {
  const isBlock = text[start + 1] === "*"
  const end = text.indexOf(isBlock ? "*/" : "\n", start + 2)

  if (end === -1) {
    return isBlock ? null : text.length
  }

  return isBlock ? end + 2 : end
}

function findEndOfString(text: string, start: number): number | null {
  const quote = text[start]

  for (let index = start + 1; index < text.length && text[index] !== "\n"; index += 1) {
    if (text[index] === "\\") {
      index += 1
    } else if (text[index] === quote) {
      return index + 1
    }
  }

  return null
}

/** Finds the end of the text in a template: after the closing quote, or after the start of the next value in it. */
function findEndOfTemplateText(text: string, start: number): number | null {
  for (let index = start; index < text.length; index += 1) {
    if (text[index] === "\\") {
      index += 1
    } else if (text[index] === "`") {
      return index + 1
    } else if (text[index] === "$" && text[index + 1] === "{") {
      return index + 2
    }
  }

  return null
}

function findEndOfPattern(text: string, start: number): number | null {
  let isInSet = false

  for (let index = start + 1; index < text.length && text[index] !== "\n"; index += 1) {
    const character = text[index]

    if (character === "\\") {
      index += 1
    } else if (character === "/" && !isInSet) {
      return index + 1
    } else if (character === "[") {
      isInSet = true
    } else if (character === "]") {
      isInSet = false
    }
  }

  return null
}
