/**
 * Turns a pattern for paths, such as `src/**\/*.stories.@(ts|tsx)`, into a regular expression. Returns null for a pattern
 * that this can't read. Not every server that Refracto runs on has `path.matchesGlob`.
 */
export function pathPattern(pattern: string): RegExp | null {
  try {
    return new RegExp(`^${convert(pattern, true)}$`)
  } catch {
    return null
  }
}

/** A `*` never stands for a name that starts with a dot, such as `.cache`. */
const NOT_HIDDEN = "(?!\\.)"

function convert(pattern: string, isNameStart: boolean): string {
  if (pattern === "") {
    return ""
  }

  const anyFolders = /^\*\*\//.exec(pattern)

  if (anyFolders && isNameStart) {
    return `(?:${NOT_HIDDEN}[^/]+/)*${convert(pattern.slice(3), true)}`
  }

  const [opening] = /^(?:[@!+?*]\(|\{)/.exec(pattern) ?? []

  if (opening) {
    const { choices, rest } = readChoices(pattern, opening)
    const group = `(?:${choices.map((choice) => convert(choice, isNameStart)).join("|")})`
    const after = convert(rest, false)

    if (opening === "!(") {
      return `${isNameStart ? NOT_HIDDEN : ""}(?!${group}${after}$)[^/]*${after}`
    }

    // `+(ts|tsx)` can repeat, but the end of a file name never does.
    if (opening === "@(" || opening === "+(" || opening === "{") {
      return `${group}${after}`
    }

    throw new SyntaxError(`Refracto can't read ${opening} in a pattern.`)
  }

  const [symbol = "", ...others] = pattern
  const rest = convert(others.join(""), symbol === "/")

  if (symbol === "*") {
    return `${isNameStart ? NOT_HIDDEN : ""}[^/]*${rest}`
  }

  if (symbol === "?") {
    return `${isNameStart ? NOT_HIDDEN : ""}[^/]${rest}`
  }

  if (symbol === "[" || symbol === "\\") {
    throw new SyntaxError(`Refracto can't read ${symbol} in a pattern.`)
  }

  return `${symbol.replace(/[$()+.|\]^}]/, String.raw`\$&`)}${rest}`
}

interface Choices {
  choices: string[]
  /** The pattern after the closing bracket. */
  rest: string
}

/** Splits `@(ts|tsx).snap` or `{ts,tsx}.snap` into its choices and what follows them. */
function readChoices(pattern: string, opening: string): Choices {
  const separator = opening === "{" ? "," : "|"
  const choices = [""]
  let depth = 0

  for (let index = opening.length; index < pattern.length; index += 1) {
    const symbol = pattern.charAt(index)

    if (depth === 0 && (symbol === ")" || symbol === "}")) {
      return { choices, rest: pattern.slice(index + 1) }
    }

    if (symbol === "(" || symbol === "{") {
      depth += 1
    } else if (symbol === ")" || symbol === "}") {
      depth -= 1
    }

    if (depth === 0 && symbol === separator) {
      choices.push("")
    } else {
      choices[choices.length - 1] += symbol
    }
  }

  throw new SyntaxError("A pattern has a bracket that never closes.")
}
