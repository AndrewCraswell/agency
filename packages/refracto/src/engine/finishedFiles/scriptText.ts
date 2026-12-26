/*
 * Just enough JavaScript to find where a value ends, and to tell a variable from a property. Bundlers write a module of the
 * app next to the next one in the same file, so this is what keeps them apart.
 */

type PartKind = "comment" | "mark" | "pattern" | "space" | "string" | "template" | "word"

/** What a bracket holds. It decides whether a slash after it divides, and whether a word in it is the name of a property. */
type Bracket = "block" | "class" | "condition" | "group" | "insert" | "list" | "object"

const CLOSED_BY: Readonly<Record<")" | "]" | "}", readonly Bracket[]>> = {
  ")": ["condition", "group"],
  "]": ["list"],
  "}": ["block", "class", "object"]
}

interface Reader {
  /** The brackets that are open, from the outside in. */
  open: Bracket[]
  /** The last word or mark. A quote stands for any text or pattern, and a letter for the name of a property. */
  last: string
  /** The last bracket that closed. */
  closed: Bracket
  /** Whether the name of a method comes next, as after `async` or `get`. */
  isKeyNext: boolean
  /** How many brackets were open at the last `class` whose body hasn't started. */
  classDepth: number
}

interface Place {
  /** How many brackets are open. */
  depth: number
  /** Whether a word here names a property or a method, such as `a` in `{ a: 1 }`. */
  isKey: boolean
  /** Whether a word here follows a dot. */
  isProperty: boolean
}

const WORD = /[\p{ID_Continue}$\u200c\u200d]+/uy
const SPACE = /\s+/y
const MARK = /=>|\+\+|--|\.\.\.|\?\.(?!\d)|[^]/uy

const BEFORE_CONDITION = new Set(["if", "while", "for", "with"])
const BEFORE_BLOCK = new Set(["", ")", ";", "{", "}", "=>", "do", "else", "finally", "static", "try"])

const BEFORE_VALUE = new Set(
  "await case delete do else extends in instanceof new of return throw typeof void yield".split(" ")
)

const MODIFIERS = new Set(["*", "async", "get", "set", "static"])

/** Words that are as short as the names that a minifier makes up. */
const SHORT_KEYWORDS = new Set(["as", "do", "if", "in", "of"])
const LONGEST_MADE_UP_NAME = 2

/**
 * Finds where a value ends: at the next comma, semicolon, or closing bracket that isn't inside it. Returns null for text that
 * doesn't seem to be JavaScript.
 */
export function findEndOfValue(text: string, start: number): number | null {
  return scan(
    text,
    start,
    (kind, from, _to, { depth }) => kind === "mark" && depth === 0 && ",;)]}".includes(text[from]!)
  )
}

/**
 * Leaves out comments, and numbers short variables in the order they appear in. A minifier gives the shortest names to the
 * variables that a whole file uses most. So an edit to one module renames the variables of all others in the file.
 */
export function normalizeScript(text: string): string {
  const numbers = new Map<string, number>()
  const parts: string[] = []

  const end = scan(text, 0, (kind, from, to, { isKey, isProperty }) => {
    const part = text.slice(from, to)

    if (kind === "comment") {
      return false
    }

    const isMadeUp =
      kind === "word" && part.length <= LONGEST_MADE_UP_NAME && !/^\d/.test(part) && !SHORT_KEYWORDS.has(part)

    const next = isMadeUp && isKey ? (text[findNextCode(text, to)] ?? "") : ""

    if (!isMadeUp || isProperty || (isKey && !",}=".includes(next))) {
      parts.push(part)

      return false
    }

    const number = numbers.get(part) ?? numbers.size
    numbers.set(part, number)
    // `{ a }` is short for `{ a: a }`, where only the second one is a variable.
    parts.push(isKey ? `${part}:#${number}` : `#${number}`)

    return false
  })

  return end === text.length ? parts.join("") : text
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

/**
 * Reads a script part by part until `visit` returns true, and returns where that part starts. Returns the length of the text if
 * it gets to the end, and null if it can't make sense of the text.
 */
function scan(
  text: string,
  start: number,
  visit: (kind: PartKind, from: number, to: number, place: Place) => boolean
): number | null {
  const reader: Reader = { open: [], last: "", closed: "group", isKeyNext: false, classDepth: -1 }
  let index = start

  while (index < text.length) {
    const kind = nameKind(text, index, reader)
    const end = findEndOfPart(text, index, kind)

    if (end === null) {
      return null
    }

    const { open, last } = reader

    const place = {
      depth: open.length,
      isKey: isKeyPlace(reader),
      isProperty: last === "." || last === "?." || last === "#"
    }

    if (visit(kind, index, end, place)) {
      return index
    }

    if (!moveOn(reader, kind, text.slice(index, end), place)) {
      return null
    }

    index = end
  }

  return reader.open.length === 0 ? index : null
}

function nameKind(text: string, index: number, { open, last, closed }: Reader): PartKind {
  const character = text[index]!

  if (isComment(text, index)) {
    return "comment"
  }

  if (character === "/") {
    return isValueNext(last, closed) ? "pattern" : "mark"
  }

  if (character === "`" || (character === "}" && open.at(-1) === "insert")) {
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
    case "mark":
    case "space":
    case "word": {
      const pattern = { mark: MARK, space: SPACE, word: WORD }[kind]
      pattern.lastIndex = start
      pattern.test(text)

      return pattern.lastIndex
    }
  }
}

function isKeyPlace({ open, last, isKeyNext }: Reader): boolean {
  const inside = open.at(-1)

  return (
    isKeyNext ||
    (inside === "object" && (last === "{" || last === ",")) ||
    (inside === "class" && (last === "{" || last === "}" || last === ";"))
  )
}

/** Remembers a part that was read. Returns false if it closes a bracket of another kind than the last one that opened. */
function moveOn(reader: Reader, kind: PartKind, part: string, { isKey, isProperty }: Place): boolean {
  const { open, last } = reader

  if (kind === "comment" || kind === "space") {
    return true
  }

  reader.isKeyNext = isKey && MODIFIERS.has(part)

  if (kind === "template") {
    if (part.startsWith("}")) {
      open.pop()
    }

    if (part.endsWith("{")) {
      open.push("insert")
    }

    reader.last = part.endsWith("{") ? "(" : '"'

    return true
  }

  if (kind === "string" || kind === "pattern") {
    reader.last = '"'

    return true
  }

  if (last === "class" && ":(,}".includes(part)) {
    // It was the name of a property.
    reader.classDepth = -1
  }

  if (part === "class" && !isProperty) {
    reader.classDepth = open.length
  } else if (part === "(") {
    open.push(BEFORE_CONDITION.has(last) ? "condition" : "group")
  } else if (part === "[") {
    open.push("list")
  } else if (part === "{" && reader.classDepth === open.length) {
    open.push("class")
    reader.classDepth = -1
  } else if (part === "{") {
    // Takes braces for an object when in doubt, because names in an object stay as they are.
    open.push(BEFORE_BLOCK.has(last) ? "block" : "object")
  } else if (part === ")" || part === "]" || part === "}") {
    reader.closed = open.pop() ?? "insert"

    if (!CLOSED_BY[part].includes(reader.closed)) {
      return false
    }
  }

  reader.last = kind === "word" && isProperty ? "a" : part

  return true
}

/** Whether a value comes next, and not an operator. A slash then starts a regular expression. */
function isValueNext(last: string, closed: Bracket): boolean {
  if (last === ")") {
    return closed === "condition"
  }

  if (last === "}") {
    return closed === "block"
  }

  return /^[\p{ID_Continue}$"\]]|^(?:\+\+|--)$/u.test(last) ? BEFORE_VALUE.has(last) : true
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
