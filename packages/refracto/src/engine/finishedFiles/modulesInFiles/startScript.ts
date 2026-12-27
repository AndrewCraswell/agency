import { findEndOfValue, findPatterns } from "../scriptText.ts"
import { QUOTES, readFileId } from "./names.ts"

/*
 * How webpack and Rspack write the script that starts the page and loads the files. A new version of one of them can need a
 * change here.
 */

const WORD = /[\w$]+/g

/** Tables in the start script that say what the files of each ID are called. They change with every edit to any file. */
const FILE_TABLE = /([\w$]+)\.(u|miniCssF|k|h|f\.miniCss)\s*=(?=\s*(?:function\b|\(?[\w$#,\s]*\)?\s*=>))/g

/** What the names in a table end with. */
const NAMED_BY = new Map([
  ["u", ".js"],
  ["miniCssF", ".css"],
  ["k", ".css"]
])

/** What webpack and Rspack call their own loaders. The page gives the ID of a file to each of them. */
const LOADERS = ["consumes", "css", "j", "miniCss", "prefetch", "preload", "remotes", "wasm"]

/** Every use of the list of loaders. The group has what follows, if it's a way to write it that is known. */
const LOADER_LIST = new RegExp(
  String.raw`\.f(?![\w$])(\s*=\s*\{\s*\}|\.(?:${LOADERS.join("|")})(?![\w$])|\)\.reduce\(|\[[\w$]+\]\()?`,
  "g"
)

/** Where the start script says how to load a file, or sets the list of loaders or one of them. */
const LOADING_SET = /\.(e|f(?:\.[\w$]+)?)\s*=(?![=>])/g

const BUILD_HASH = /^\s*(?:function\s*\(\)\s*\{\s*return|\(\)\s*=>)\s*\(?\s*"[\da-f]{8,}"\s*\)?\s*;?\s*\}?\s*$/

const IDS_WITH_STYLES = /\{\s*(?:"[^"\n]+"|[\w$]+)\s*:\s*1(?:\s*,\s*(?:"[^"\n]+"|[\w$]+)\s*:\s*1)*\s*,?\s*\}/

/** One entry of such a table: `8:"card"`, `8===e?"card.css"`, or `if(8===e)return"card.css"`. */
const TABLE_ENTRY = /(?:"([^"\n]+)"|([\w$]+))\s*(?::|===\s*[\w$#]+\s*(?:\?|\)\s*return))\s*"([^"\n]+)"/g

/** The script that starts the page, without the names of the files in it. */
export interface StartScript {
  text: string
  /** The parts that name the styles of each ID. */
  styleTables: readonly string[]
}

/** A part of that script that says something about the file of each ID. */
interface FileTable {
  /** The object that has it. */
  owner: string
  name: string
  from: number
  end: number
  value: string
}

/**
 * Whether the start script loads files only in the ways of webpack and Rspack. Anything else gets the ID of each file, too, and
 * could do something for some of them, such as `e<8&&…`. No search for an ID finds all ways to write that. An escape could be a
 * part of an ID, so a script with one isn't known either.
 */
export function hasOnlyKnownLoaders(script: string): boolean {
  const set = [...script.matchAll(LOADING_SET)].map(([, name]) => name!)

  return (
    ["e", "f"].every((name) => set.includes(name)) &&
    new Set(set).size === set.length &&
    !/\\[xu]/.test(script) &&
    [...script.matchAll(LOADER_LIST)].every(([, known]) => known !== undefined)
  )
}

/** Takes the names of the files out of the script that loads them. The files themselves count for the stories that use them. */
export function takeFileTables(script: string): StartScript {
  const tables = findFileTables(script)
  let text = ""
  let position = 0

  for (const { name, from, end, value } of tables) {
    if (from >= position && (name !== "h" || BUILD_HASH.test(value))) {
      text += script.slice(position, from) + (name === "f.miniCss" ? value.replace(IDS_WITH_STYLES, "{}") : "")
      position = end
    }
  }

  return {
    text: text + script.slice(position),
    styleTables: tables.filter(({ name }) => name === "miniCssF" || name === "k").map(({ value }) => value)
  }
}

/** Finds the bundler's own tables. Code of the app can be in the same script, and have something with such a name. */
function findFileTables(script: string): FileTable[] {
  const tables = [...script.matchAll(FILE_TABLE)].flatMap(({ 0: start, 1: owner, 2: name, index }) => {
    const from = index + start.length
    const end = findEndOfValue(script, from)
    const value = end === null ? "" : script.slice(from, end)

    return end !== null && value.includes(NAMED_BY.get(name!) ?? "")
      ? [{ owner: owner!, name: name!, from, end, value }]
      : []
  })

  // Only the bundler's own object has the names of scripts. When two of them look like it, the whole script counts.
  const [scripts, ...others] = tables.filter(({ name }) => name === "u")

  return scripts && others.length === 0 ? tables.filter(({ owner }) => owner === scripts.owner) : []
}

/**
 * Returns whether the start script can have a rule for an ID. A known loader can have one, such as for packages that several apps
 * share. Any mention of the ID counts as one, and so does a pattern that fits it, because webpack and Rspack write 5, 6, and 7
 * as `[5-7]`.
 */
export function createRuleFinder(starts: readonly StartScript[]): (id: string) => boolean {
  const text = starts.map((start) => start.text).join("\n")
  const words = new Set([...text.matchAll(WORD)].map(([word]) => readFileId(word)))
  const patterns = findPatterns(text)

  // An ID with a special letter or an escape can look different in each file, such as `"über"`, `über`, and `"\xfcber"`.
  return (id) =>
    /[^ -~]|\\/.test(id) ||
    words.has(id) ||
    QUOTES.some((quote) => text.includes(quote + id + quote)) ||
    patterns === null ||
    patterns.some((pattern) => pattern.test(id))
}

/** Finds the styles that the page loads for each ID. */
export function findStyles(files: readonly string[], tables: readonly string[]): Map<string, readonly string[]> {
  const styles = files.filter((file) => file.endsWith(".css"))
  const found = new Map<string, readonly string[]>()

  for (const [, quoted, word, name] of tables.flatMap((table) => [...table.matchAll(TABLE_ENTRY)])) {
    const id = quoted ?? readFileId(word!)
    const matches = styles.filter((file) => file.includes(name!))

    if (matches.length > 0) {
      found.set(id, [...new Set([...(found.get(id) ?? []), ...matches])])
    }
  }

  return found
}
