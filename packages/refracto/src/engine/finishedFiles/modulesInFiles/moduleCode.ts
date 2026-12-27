import { nameModule, QUOTES, readFileId, readFileIds, removeEscapes } from "./names.ts"

/*
 * How webpack and Rspack write what a module uses: other modules, files to load, and lists to choose from. A new version of one
 * of them can need a change here.
 */

/** The bundler's name for a module with a list of files to choose from while the page runs. */
const LIST_NAME = / lazy recursive\b/

/** The name of any list that the bundler makes for `require(name)` or `import(name)`, also one without files. */
const ANY_LIST_NAME = / (?:sync|weak|async-weak|eager|lazy|lazy-once)(?: |$)/

/** A list says which files it has with `keys`. Without any, that is `t.keys=()=>[]`. */
const HAS_NO_FILES = /\.keys\s*=\s*(?:\(\)\s*=>\s*\(?|function\s*\(\)\s*\{\s*return\s*)\[\]/

/** What follows the name of a list in `load("./src lazy recursive")("./card.stories.ts")`. It isn't kept for another call. */
const CALLED_AT_ONCE = /["'`]\s*\)\s*\(/y

const LIST_LINE =
  /("[^"\n]{1,1000}"\s*:\s*\[\s*"([^"\n]{1,1000})"((?:\s*,\s*(?:\d+|"[^"\n]*"|\[[^[\]]*\])){0,500})\s*,?\s*\])\s*,?\s*/g

/** The IDs of files in a line, which have a list of their own. A number before it says how to import the story. */
const LIST_OF_IDS = /\[[^[\]]*\]/g

/** The ID of a file that a module loads on demand, as in `n.e(8)`, or that it makes an address from, as in `n.u(8)`. */
const LOADED_ID = /\.[eu]\(\s*(?:\/\*[^]*?\*\/\s*)?("[^"\n]*"|\d\w*)/g

/** What a module gets: `(e,t,n){…}`, `e=>{…}`, `((e,t,n)=>{…})`, or `function(e,t,n){…}`. */
const PARAMETERS =
  /^\(*\s*(?:function\b\s*[\w$]*\s*)?(?:([\w$]+)\s*=>|\(\s*((?:[\w$]+(?:\s*,\s*[\w$]+)*)?)\s*\)\s*(?:=>|\{))/

/** Whether a module is a list of files to choose from while the page runs. */
export const isList = (id: string) => LIST_NAME.test(id)

/**
 * Whether a module is a list without any files. The bundler writes one for `require(name)` when it finds nothing that this
 * could mean. All it does is fail, so it looks the same until it gets a file.
 */
export const isEmptyList = (id: string, code: string) => ANY_LIST_NAME.test(id) && HAS_NO_FILES.test(code)

interface StoryLine {
  storyFile: string
  text: string
  /** The files that the page needs for it. */
  ids: readonly string[]
}

/** A list without the lines of story files, and those. */
interface ListModule {
  whole: string
  text: string
  ids: readonly string[]
  lines: readonly StoryLine[]
}

/** Takes the lines of the story files out of a list, and writes what each file does in place of its ID. */
export function takeListLines(
  code: string,
  storyFiles: ReadonlySet<string>,
  describeFile: (id: string) => string
): ListModule {
  const lines: StoryLine[] = []
  const otherIds: string[] = []

  const describeFiles = (end: string) =>
    end.replaceAll(LIST_OF_IDS, (list) => JSON.stringify(readFileIds(list).map(describeFile)))

  const text = code.replaceAll(LIST_LINE, (_whole, line: string, quotedId: string, end: string) => {
    const storyFile = removeEscapes(quotedId)
    const ids = readFileIds(end)
    const endStart = line.lastIndexOf(end)
    const named = line.slice(0, endStart) + describeFiles(line.slice(endStart))

    if (storyFiles.has(storyFile)) {
      lines.push({ storyFile, text: named, ids })

      return ""
    }

    otherIds.push(...ids)

    // Whether a comma follows depends on the line after it, which can be one of those that go.
    return `${named},`
  })

  return { whole: [text, ...lines.map((line) => line.text)].join("\n"), text, ids: otherIds, lines }
}

/** Finds the IDs of the files that a module loads, if they are in its code. */
export function findLoadedIds(code: string): string[] {
  return [...code.matchAll(LOADED_ID)].map(([, id]) => readFileId(id!))
}

/** What ends a text in quotes, or could hide its end. */
const QUOTE_ENDS = new Map(QUOTES.map((quote) => [quote, new RegExp(String.raw`[${quote}\\\n]`, "g")]))

const LINE_END = /[\n\r\u2028\u2029]/

/**
 * Visits everything between two quotes of a kind on one line. That includes text between two strings, which is never a
 * module's name. Goes through the text only once: when a line ends before the quote closes, no other quote before that place
 * closes either. A data file can be a single line with millions of quotes.
 */
function visitQuoted(
  text: string,
  quote: string,
  longest: number,
  visit: (content: string, start: number, end: number) => void
): void {
  const ends = QUOTE_ENDS.get(quote)!
  let start = text.indexOf(quote)

  while (start !== -1) {
    let hasEscapes = false
    ends.lastIndex = start + 1
    let end = ends.exec(text)

    while (end?.[0] === "\\" && !LINE_END.test(text[end.index + 1] ?? "\n")) {
      hasEscapes = true
      ends.lastIndex = end.index + 2
      end = ends.exec(text)
    }

    if (!end) {
      return
    }

    if (end[0] !== quote) {
      start = text.indexOf(quote, end.index)
      continue
    }

    const length = end.index - start - 1

    if (length > 0 && length <= longest) {
      const content = text.slice(start + 1, end.index)
      visit(hasEscapes ? removeEscapes(content) : content, start, end.index)
    }

    start = end.index
  }
}

/** Finds the modules that a text mentions, in the order it does. A list that the text can use many times counts twice. */
export function createModuleFinder(codeById: ReadonlyMap<string, unknown>): (text: string) => string[] {
  // The name of a module can be a whole image, and a letter in it can take six characters, as in `\u00fc`. Without any limit,
  // a data file with one long text would take too much memory.
  const lengths = new Set([...codeById.keys()].map((id) => id.length))
  const longest = Math.max(5000, ...[...lengths].map((length) => length * 6))

  return (text) => {
    const found: [index: number, name: string][] = []

    for (const quote of QUOTES) {
      visitQuoted(text, quote, longest, (content, index, end) => {
        // Most texts have another length than any name, which is faster to see.
        if (!lengths.has(content.length) || !codeById.has(content)) {
          return
        }

        found.push([index, nameModule(content)])
        CALLED_AT_ONCE.lastIndex = end

        if (isList(content) && !CALLED_AT_ONCE.test(text)) {
          found.push([index, nameModule(content)])
        }
      })
    }

    return found.toSorted(([a], [b]) => a - b).map(([, name]) => name)
  }
}

/**
 * Whether a module can load a file whose ID isn't in its code, as in `n.e(id)`. An app can do that with
 * `__webpack_chunk_load__`. The third thing that a module gets loads modules and files. When it isn't certain what that is
 * called, everything that looks like such a call counts.
 */
export function worksOutFileId(code: string): boolean {
  const [, only, list = only] = PARAMETERS.exec(code) ?? []
  const names = list?.split(",").map((name) => name.trim())

  if (names && names.length < 3) {
    return false
  }

  const loader = names ? String.raw`(?<![\w$.])${names[2]!.replaceAll("$", String.raw`\$`)}\s*` : ""
  const fixedId = String.raw`\s*\(\s*(?:/\*[^]*?\*/\s*)?(?:"[^"\n]*"|\d\w*)\s*[,)]`

  return new RegExp(String.raw`${loader}\.\s*[eu](?![\w$])(?!${fixedId})`).test(code)
}
