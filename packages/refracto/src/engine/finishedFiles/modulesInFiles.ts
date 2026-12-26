import { hashBytes } from "../../hash.ts"
import { readNames, type FinishedStorybook, type Piece } from "./pieces.ts"
import { findEndOfValue, findNextCode, normalizeScript } from "./scriptText.ts"

/*
 * webpack and Rspack put many modules into one file: `push([["8y"],{"./src/Button.tsx"(e,t,n){…}}])`. Each has its path as a
 * name. Which modules share a file depends on the size of all of them, so only the modules count here, and not the files.
 *
 * One module has a list with a line for each story file: `"./Button.stories.tsx":["./src/Button.stories.tsx",["8y"]]`. The line
 * says which module it is, and the IDs of the files that the page needs for it.
 */

const MODULES_START = /(?:["']use strict["'];\s*)?[^;{}]{1,400}?\.push\(\s*\[\s*\[[^\]]*\]\s*,\s*\{/y
const MODULE_NAME = /(?:"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|([\w$]+))(?=\s*(?:[(:]|\/\*))/y

/** What follows the modules in a file that has nothing to run. */
const NOTHING_TO_RUN = /^\(\[\s*\]\s*\)\s*;?\s*$/

/** A development build keeps the code of each module in a string. */
const CODE_IN_STRING = /^[^{]{0,200}\{\s*(?:["']use strict["'];\s*)?eval\(/

const LIST_LINE =
  /"[^"\n]{1,1000}"\s*:\s*\[\s*"([^"\n]{1,1000})"((?:\s*,\s*(?:\d+|"[^"\n]*"|\[[^[\]]*\]))*)\s*,?\s*\]\s*,?\s*/g

/** Loads files on demand, and then goes on with a module in them. */
const LOAD_FILES =
  /(?<![\w$#])(?:Promise\.all\(\s*\[(?:\s*[\w$#]+\.e\([^()]*\)\s*,?)+\s*\]\s*\)|[\w$#]+\.e\([^()]*\))(?=\s*\.then\()/g

const LOAD_FILE = /\.e\(\s*("[^"\n]*"|\d+)[^()]*\)/g
const FILE_IDS = /\d+|"([^"]*)"/g
const QUOTED = /["'`]([^"'`\n]{1,5000})(?=["'`])/g

/** Tables in the start script that say what the files of each ID are called. They change with every edit to any file. */
const FILE_TABLE = /\.(u|miniCssF|k|h|f\.miniCss)\s*=(?=\s*(?:function\b|\(?[\w$#,\s]*\)?\s*=>))/g
const BUILD_HASH = /^\s*(?:function\s*\(\)\s*\{\s*return|\(\)\s*=>)\s*\(?\s*"[\da-f]+"\s*\)?\s*;?\s*\}?\s*$/
const IDS_WITH_STYLES = /\{\s*(?:(?:\d+|"[^"\n]+"|[\w$]+)\s*:\s*1\s*,?\s*)+\}/

/** One entry of such a table: `8:"card"`, `8===e?"card.css"`, or `if(8===e)return"card.css"`. */
const TABLE_ENTRY = /(?:(\d+)|"([^"\n]+)"|([\w$]+))\s*(?::|===\s*[\w$#]+\s*(?:\?|\)\s*return))\s*"([^"\n]+)"/g

/** The script that starts the page, without the names of the files in it. */
interface StartScript {
  text: string
  /** The parts that name the styles of each ID. */
  styleTables: readonly string[]
}

interface ModuleFile {
  modules: readonly (readonly [id: string, code: string])[]
  /** What the page runs besides, or null if there is nothing else in the file. */
  toRun: string | null
}

const nameModule = (id: string) => `module ${id}`

export function hasModules(script: string): boolean {
  return findModules(script) !== null
}

/** Takes apart a build that keeps many modules in one file. Returns the reason when it can't be certain of something. */
export async function readModulesInFiles(options: {
  page: string
  files: readonly string[]
  /** The scripts and styles, by path. */
  texts: ReadonlyMap<string, string>
  storyFiles: ReadonlySet<string>
  hashFiles(this: void, files: readonly string[]): Promise<ReadonlyMap<string, string>>
}): Promise<FinishedStorybook | { reason: string }> {
  const { page, files, texts, storyFiles, hashFiles } = options
  const codeById = new Map<string, Set<string>>()
  const modulesByFile = new Map<string, readonly string[]>()
  /** What is left to read after the modules. */
  const rest = new Map<string, string>()
  const styleTables: string[] = []

  for (const [file, text] of texts) {
    if (file.endsWith(".css")) {
      rest.set(file, text.replaceAll(/\/\*#[^]*?\*\//g, ""))
      continue
    }

    const start = findModules(text)

    if (start === null) {
      const script = takeFileTables(normalizeScript(text))
      rest.set(file, script.text)
      styleTables.push(...script.styleTables)
      continue
    }

    const content = takeModules(text, start)

    if (!content) {
      return { reason: `Refracto can’t read ${file} in this Storybook` }
    }

    for (const [id, code] of content.modules) {
      codeById.set(id, (codeById.get(id) ?? new Set()).add(code))
    }

    if (content.toRun === null) {
      const names = content.modules.map(([id]) => nameModule(id))
      modulesByFile.set(file, names)
    } else {
      rest.set(file, content.toRun)
    }
  }

  const doubt = findDoubt(codeById, storyFiles)

  if (doubt !== null) {
    return { reason: doubt }
  }

  const stylesById = findStyles(files, styleTables)
  const stylesByStoryFile = new Map<string, readonly string[]>()
  const read = readNames(files)

  const findListedStyles = (ids: string) =>
    [...ids.matchAll(FILE_IDS)].flatMap(([number, name]) => stylesById.get(name ?? number) ?? [])

  const readPiece = (text: string): Piece => {
    const styles: string[] = []

    const withoutIds = text
      .replaceAll(LIST_LINE, (line, quotedId: string, ids: string) => {
        const id = removeEscapes(quotedId)

        // Other data can look like such a line, and has to stay as it is.
        if (!codeById.has(id)) {
          return line
        }

        if (storyFiles.has(id)) {
          stylesByStoryFile.set(id, [...(stylesByStoryFile.get(id) ?? []), ...findListedStyles(ids)])

          return ""
        }

        styles.push(...findListedStyles(ids))

        return line.replace(ids, "")
      })
      .replaceAll(LOAD_FILES, (calls) =>
        calls.replaceAll(LOAD_FILE, (_call, id: string) => {
          styles.push(...findListedStyles(id))

          return ".e()"
        })
      )

    const { content, files: names } = read(withoutIds)

    const modules: string[] = []

    // One by one, because a module can be a data file with millions of quoted words.
    for (const [, quoted] of withoutIds.matchAll(QUOTED)) {
      const id = removeEscapes(quoted!)

      if (codeById.has(id)) {
        modules.push(nameModule(id))
      }
    }

    return { hash: hashBytes(content), uses: [...styles, ...names, ...modules] }
  }

  const modules = [...codeById].map(([id, codes]) => {
    const versions = [...codes].map((code) => readPiece(normalizeScript(code)))
    const hashes = new Set(versions.map(({ hash }) => hash))

    return [
      nameModule(id),
      { hash: [...hashes].toSorted().join(), uses: versions.flatMap(({ uses }) => uses) }
    ] as const
  })

  const pieces = new Map<string, Piece>([
    ...modules,
    ...[...rest].map(([file, text]) => [file, readPiece(text)] as const),
    // Other files can name one of these, which alone says nothing about the modules in it.
    ...[...modulesByFile.keys()].map((file) => [file, { hash: "", uses: [] }] as const)
  ])

  const pagePiece = readPiece(page)
  const usedNames = new Set([pagePiece, ...pieces.values()].flatMap(({ uses }) => uses))
  const otherFiles = await hashFiles([...usedNames].filter((name) => !pieces.has(name)))

  return {
    page: pagePiece,
    storyFiles: new Map(
      [...storyFiles].map((file) => [
        file,
        { hash: "", uses: [nameModule(file), ...(stylesByStoryFile.get(file) ?? [])] }
      ])
    ),
    pieces: new Map([...pieces, ...[...otherFiles].map(([file, hash]) => [file, { hash, uses: [] }] as const)]),
    modulesByFile,
    judgeUnused(names) {
      const unused = new Set(names)
      const id = [...codeById.keys()].find((name) => unused.has(nameModule(name)))

      // Bundlers leave out what nobody uses, so something uses this module in a way that isn't known here. Any other file can
      // be one that was only copied. A run notices when a story asks for it.
      return id === undefined ? { everyStory: [] } : { reason: `Refracto can’t tell which stories use ${id}` }
    }
  }
}

/** Finds something in the modules that means that names don't lead from one to the next. */
function findDoubt(codeById: ReadonlyMap<string, ReadonlySet<string>>, storyFiles: ReadonlySet<string>): string | null {
  if ([...codeById.keys()].some((id) => /^\d+$/.test(id))) {
    return "the modules in this Storybook have numbers instead of names"
  }

  if ([...codeById.values()].some((codes) => [...codes].some((code) => CODE_IN_STRING.test(code)))) {
    return "this Storybook was built for development, with its code in strings"
  }

  const missing = [...storyFiles].find((file) => !codeById.has(file))

  return missing === undefined ? null : `Refracto can’t find ${missing} in the finished Storybook`
}

/** Returns where the first module starts, or null in a file without any. */
function findModules(script: string): number | null {
  MODULES_START.lastIndex = findNextCode(script, 0)

  return MODULES_START.test(script) ? MODULES_START.lastIndex : null
}

/** Takes the modules out of a file. Returns null if it isn't clear where one of them ends. */
function takeModules(text: string, start: number): ModuleFile | null {
  const modules: [string, string][] = []
  let index = findNextCode(text, start)

  while (text[index] !== "}") {
    MODULE_NAME.lastIndex = index
    const name = MODULE_NAME.exec(text)
    const codeStart = MODULE_NAME.lastIndex
    const end = name && findEndOfValue(text, codeStart)

    if (!name || end === null || !",}".includes(text[end] ?? "-")) {
      return null
    }

    modules.push([removeEscapes(name[1] ?? name[2] ?? name[3]!), text.slice(codeStart, end)])
    index = findNextCode(text, text[end] === "," ? end + 1 : end)
  }

  const toRun = normalizeScript(`([${text.slice(index + 1)}`)

  // The other files that have to be there first.
  return { modules, toRun: NOTHING_TO_RUN.test(toRun) ? null : toRun.replace(/\.O\(0,\s*\[[^\]]*\]/, ".O(0,[]") }
}

/** Takes the names of the files out of the script that loads them. The files themselves count for the stories that use them. */
function takeFileTables(script: string): StartScript {
  const styleTables: string[] = []
  let text = ""
  let position = 0

  for (const { 0: start, 1: name, index } of script.matchAll(FILE_TABLE)) {
    const from = index + start.length
    const end = index < position ? null : findEndOfValue(script, from)

    if (end === null) {
      continue
    }

    const table = script.slice(from, end)
    const isStyleTable = (name === "miniCssF" || name === "k") && table.includes(".css")

    if (isStyleTable) {
      styleTables.push(table)
    }

    if (isStyleTable || (name === "u" && table.includes(".js")) || (name === "h" && BUILD_HASH.test(table))) {
      text += script.slice(position, from)
      position = end
    } else if (name === "f.miniCss") {
      text += script.slice(position, from) + table.replace(IDS_WITH_STYLES, "{}")
      position = end
    }
  }

  return { text: text + script.slice(position), styleTables }
}

/** Finds the styles that the page loads for each ID. */
function findStyles(files: readonly string[], tables: readonly string[]): Map<string, readonly string[]> {
  const styles = files.filter((file) => file.endsWith(".css"))
  const found = new Map<string, readonly string[]>()

  for (const [, number, quoted, word, name] of tables.flatMap((table) => [...table.matchAll(TABLE_ENTRY)])) {
    const id = number ?? quoted ?? word!
    const matches = styles.filter((file) => file.includes(name!))
    found.set(id, [...new Set([...(found.get(id) ?? []), ...matches])])
  }

  return found
}

function removeEscapes(quoted: string): string {
  return quoted.includes("\\") ? quoted.replaceAll(/\\(.)/g, "$1") : quoted
}
