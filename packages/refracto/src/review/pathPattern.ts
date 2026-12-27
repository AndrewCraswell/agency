/** Says whether a path has the form of a pattern. */
export type PathMatcher = (path: string, work: Work) => boolean

/** How many more steps the patterns of one repository may take. */
export interface Work {
  stepsLeft: number
}

/** The patterns need more work than any real project does. */
export class TooMuchWorkError extends Error {
  override name = "TooMuchWorkError"
}

/** One part of a pattern, and the part that has to match after it. */
type Part =
  | { kind: "end" }
  | { kind: "symbol"; symbol: string; next: Part }
  /** `?`, which is any symbol of a name. */
  | { kind: "any"; isNameStart: boolean; next: Part }
  /** `*`, which is the rest of a name or less. */
  | { kind: "rest"; isNameStart: boolean; next: Part }
  /** `**` and its slash, which are any number of folders. */
  | { kind: "folders"; next: Part }
  /** Each choice goes on with what follows the brackets. */
  | { kind: "choices"; choices: readonly Part[] }
  /** Anything that doesn't start with one of these texts. */
  | { kind: "not"; texts: readonly string[]; next: Part }
  /** One or more of these texts, one after the other. */
  | { kind: "repeat"; texts: readonly string[]; next: Part }

const END: Part = { kind: "end" }

const PLAIN_TEXT = /^[^*?[\]()\\]+$/

/** Braces with no others in them. */
const BRACES = /^(.*?)\{([^{}]*)\}(.*)$/s

/**
 * Two stars at the end find everything in a folder, and next to brackets they are hardly on purpose. Storybook
 * doesn't take a `?` at the end of brackets, or after them, for a symbol of a name.
 */
const UNCLEAR = /\*\*(?:[@+!]\(|$)|\)(?:\*\*|\?)|\?[|)]/

const WILDCARD = /^[*?]/

/** Longer than any path that Git can check out on every computer. */
const LONGEST_PATTERN = 1000

/** Real projects need fewer than ten. */
const MOST_PATTERNS = 100

/**
 * Reads a pattern for paths, such as `src/**\/*.stories.@(ts|tsx)`, with the same result as Storybook. Returns null for a
 * pattern that this can't read.
 *
 * The patterns come from other people's repositories, so this isn't a regular expression: six stars in a row would keep one
 * busy for half a minute. Here, each part looks at each place in a path only once.
 */
export function pathPattern(pattern: string): PathMatcher | null {
  // What is left of a `..` leads out of the repository, or is in braces.
  if (pattern.length > LONGEST_PATTERN || pattern.includes("..")) {
    return null
  }

  const starts = writeOutBraces(pattern)?.map((written) =>
    UNCLEAR.test(written) ? null : readPattern(written, true, END)
  )

  return starts?.every((start) => start !== null)
    ? (path, work) => starts.some((start) => matches(start, path, work))
    : null
}

/** Returns `a/b` and `a/c` for `a/{b,c}`. Returns null when there are too many, and for braces without a choice. */
function writeOutBraces(pattern: string): string[] | null {
  const open = [pattern]
  const written: string[] = []

  for (let next = open.pop(); next !== undefined; next = open.pop()) {
    const [, before = "", choices = "", after = ""] = BRACES.exec(next) ?? []

    if (isUnclearChoice(before, choices.split(","), after)) {
      return null
    }

    if (choices.includes(",")) {
      open.push(...choices.split(",").map((choice) => `${before}${choice}${after}`))
    } else if (/[{}]/.test(next)) {
      return null
    } else {
      written.push(next)
    }

    if (open.length + written.length > MOST_PATTERNS) {
      return null
    }
  }

  return written
}

/**
 * Says whether a pattern means something else once its braces are written out. In brackets it does. It also does when a
 * wildcard then follows a slash, because only there it leaves out names that start with a dot, or another star.
 */
function isUnclearChoice(before: string, choices: readonly string[], after: string): boolean {
  const isInBrackets = before.split("(").length > before.split(")").length
  const isAtEdge = /(?:^|[/*{,])$/.test(before)

  return (
    isInBrackets ||
    before.endsWith("**") ||
    choices.some(
      (choice) =>
        /^\*\*|\*\*$/.test(choice) ||
        (isAtEdge && WILDCARD.test(choice || after)) ||
        (/[/*]$/.test(choice) && WILDCARD.test(after))
    )
  )
}

/** Reads from the end to the start, so that every part knows the one after it. Returns null for what it can't read. */
function readPattern(pattern: string, isNameStart: boolean, end: Part): Part | null {
  if (pattern === "") {
    return end
  }

  if (isNameStart && pattern.startsWith("**/")) {
    const next = readPattern(pattern.slice(3), true, end)

    return next && { kind: "folders", next }
  }

  if (/^[@!+?*]\(/.test(pattern)) {
    return readBrackets(pattern, isNameStart, end)
  }

  const symbol = pattern.charAt(0)
  const next = "[\\".includes(symbol) ? null : readPattern(pattern.slice(1), symbol === "/", end)

  if (!next) {
    return null
  }

  if (symbol === "*") {
    return { kind: "rest", isNameStart, next }
  }

  return symbol === "?" ? { kind: "any", isNameStart, next } : { kind: "symbol", symbol, next }
}

/** Reads what starts with `@(ts|tsx)`, `+(ts|tsx)`, or `!(test)`. The other brackets are too rare. */
function readBrackets(pattern: string, isNameStart: boolean, end: Part): Part | null {
  const brackets = splitChoices(pattern)
  const next = brackets && readPattern(brackets.rest, false, end)

  // What follows such a choice could be the start of a name for this choice only.
  if (!next || brackets.choices.some((choice) => choice === "" || choice.endsWith("/") || choice.includes("**"))) {
    return null
  }

  if (pattern.startsWith("@")) {
    const choices = brackets.choices.flatMap((choice) => readPattern(choice, false, next) ?? [])

    return choices.length === brackets.choices.length ? { kind: "choices", choices } : null
  }

  const texts = brackets.choices

  if (!texts.every((text) => PLAIN_TEXT.test(text))) {
    return null
  }

  if (pattern.startsWith("+")) {
    return { kind: "repeat", texts, next }
  }

  // Storybook reads `!(test).ts` like this, too: it also leaves out `tests.ts`. It's only different at the end of a pattern.
  return pattern.startsWith("!") && brackets.rest !== "" && !texts.some((text) => text.includes("/"))
    ? { kind: "not", texts, next: { kind: "rest", isNameStart: false, next } }
    : null
}

interface Brackets {
  choices: string[]
  /** The pattern after the closing bracket. */
  rest: string
}

/** Splits `@(ts|tsx).snap` into its choices and what follows them. Returns null when it never closes. */
function splitChoices(pattern: string): Brackets | null {
  const choices = [""]
  let depth = 0

  for (let index = 2; index < pattern.length; index += 1) {
    const symbol = pattern.charAt(index)

    if (depth === 0 && symbol === ")") {
      return { choices, rest: pattern.slice(index + 1) }
    }

    if (symbol === "(") {
      depth += 1
    } else if (symbol === ")") {
      depth -= 1
    }

    if (depth === 0 && symbol === "|") {
      choices.push("")
    } else {
      choices[choices.length - 1] += symbol
    }
  }

  return null
}

function matches(start: Part, path: string, work: Work): boolean {
  /** What each part answered at each place. */
  const answers = new Map<Part, Map<number, boolean>>()

  /** Whether the path from this place on has the form of this part and all after it. */
  function matchesFrom(first: Part, place: number): boolean {
    let part = first
    let index = place

    // Most of a pattern is plain text, which needs no memory.
    while (part.kind === "symbol") {
      takeStep(work)

      if (path[index] !== part.symbol) {
        return false
      }

      part = part.next
      index += 1
    }

    if (part.kind === "end") {
      return index === path.length
    }

    takeStep(work)

    if (part.kind === "rest" || part.kind === "folders") {
      return (part.kind === "folders" || !part.isNameStart || !isHidden(path, index)) && matchesLater(part, index)
    }

    if (part.kind === "any") {
      return isInName(path, index) && !(part.isNameStart && isHidden(path, index)) && matchesFrom(part.next, index + 1)
    }

    if (part.kind === "not") {
      return !part.texts.some((text) => path.startsWith(text, index)) && matchesFrom(part.next, index)
    }

    const known = readAnswers(part)

    const answer =
      known.get(index) ??
      (part.kind === "repeat" ? matchesRepeat(part, index) : part.choices.some((choice) => matchesFrom(choice, index)))

    known.set(index, answer)

    return answer
  }

  function matchesRepeat(part: Extract<Part, { kind: "repeat" }>, index: number): boolean {
    const known = readAnswers(part)
    const places = new Set([index])

    // This also visits the places that it adds on the way.
    for (const place of places) {
      if (place > index && (known.get(place) || matchesFrom(part.next, place))) {
        return true
      }

      // Nothing after a place that was no use before can help now.
      for (const text of known.has(place) ? [] : part.texts) {
        takeStep(work)

        if (path.startsWith(text, place)) {
          places.add(place + text.length)
        }
      }
    }

    for (const place of places) {
      known.set(place, false)
    }

    return false
  }

  /** Tries what follows a star at every place that the star can reach. All of them have the same answer in the end. */
  function matchesLater(part: Extract<Part, { kind: "folders" | "rest" }>, index: number): boolean {
    const known = readAnswers(part)
    const tried: number[] = []
    let answer: boolean | undefined
    let place = index

    while (answer === undefined) {
      const next = part.kind === "rest" ? place + 1 : path.indexOf("/", place) + 1
      const canGoOn = isInName(path, place) && next > place && (part.kind === "rest" || !isHidden(path, place))

      tried.push(place)
      answer = known.get(place) ?? (matchesFrom(part.next, place) || (canGoOn ? undefined : false))
      place = next
    }

    for (const triedPlace of tried) {
      known.set(triedPlace, answer)
    }

    return answer
  }

  function readAnswers(part: Part): Map<number, boolean> {
    const known = answers.get(part) ?? new Map<number, boolean>()
    answers.set(part, known)

    return known
  }

  return matchesFrom(start, 0)
}

function isInName(path: string, index: number): boolean {
  return index < path.length && path[index] !== "/"
}

/** A star never stands for a name that starts with a dot, such as `.cache`. */
function isHidden(path: string, index: number): boolean {
  return path[index] === "."
}

function takeStep(work: Work) {
  work.stepsLeft -= 1

  if (work.stepsLeft < 0) {
    throw new TooMuchWorkError()
  }
}
