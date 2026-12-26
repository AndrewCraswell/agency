import { hashBytes } from "../../hash.ts"
import { readNames, type FinishedStorybook, type Piece, type StoryList } from "./pieces.ts"
import { findEndOfValue, findNextCode } from "./scriptText.ts"

/*
 * webpack and Rspack put many modules into one file: `push([["8y"],{"./src/Button.tsx"(e,t,n){…}}])`. Each has its path as a
 * name. Which modules share a file depends on the size of all of them, so only the modules count here, and not the files.
 *
 * One module has a list with a line for each story file: `"./Button.stories.tsx":["./src/Button.stories.tsx",["8y"]]`. The line
 * says which module it is, and the IDs of the files that the page needs for it.
 *
 * Those IDs change with every edit, so they are left out where the bundler wrote them. All other text counts as it is.
 */

/**
 * The list that all files of a bundle add their modules to: `(self.list=self.list||[])`, or
 * `(Array.isArray(self.list)?self.list:self.list=[])`.
 */
const LISTS = [
  /(?:["']use strict["'];\s*)?\(([\w$.]+(?:\["[^"\n]+"\])?)\s*=\s*\1\s*\|\|\s*\[\s*\]\s*\)/y,
  /(?:["']use strict["'];\s*)?\(Array\.isArray\(([\w$.]+(?:\["[^"\n]+"\])?)\)\s*\?\s*\1\s*:\s*\(?\1\s*=\s*\[\s*\]\s*\)?\s*\)/y
]

/** `.push([["8y"],{`, with the IDs of the file. */
const MODULES_START = /\.push\(\s*\[\s*\[([^\]]*)\]\s*,\s*\{/y

const MODULE_NAME = /(?:"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|([\w$]+))(?=\s*(?:[(:]|\/\*))/y

/** What follows the modules in a file that has nothing to run. */
const NOTHING_TO_RUN = /^\s*\}\s*\]\s*\)\s*;?\s*$/

/** The files that have to be there before the page can start. */
const FILES_TO_WAIT_FOR = /\.O\(0,\s*\[[^\]]*\]/

/** A development build keeps the code of each module in a string. */
const CODE_IN_STRING = /^[^{]{0,200}\{\s*(?:["']use strict["'];\s*)?eval\(/

/** The bundler's name for a module with a list of files to choose from while the page runs. */
const LIST_NAME = / lazy recursive\b/

/** What follows the name of a list in `load("./src lazy recursive")("./card.stories.ts")`. It isn't kept for another call. */
const CALLED_AT_ONCE = /["'`]\s*\)\s*\(/y

const LIST_LINE =
  /("[^"\n]{1,1000}"\s*:\s*\[\s*"([^"\n]{1,1000})")(\s*,\s*[1379](?=\s*[,\]]))?((?:\s*,\s*(?:\d+|"[^"\n]*"|\[[^[\]]*\])){0,500})\s*,?\s*\]\s*,?\s*/g

/** The names that a module has for itself, its exports, and what loads other modules. */
const PARAMETERS = /^(?:\(\s*)?(?:function\s*[\w$]*\s*)?\(([^()]*)\)/

const LOAD_FILES =
  /(?<![\w$#.])(?:Promise\.all\(\s*\[((?:\s*[\w$]+\.e\([^()]*\)\s*,?){1,500})\s*\]\s*\)|([\w$]+\.e\([^()]*\)))(?=\s*\.then\()/g

const LOAD_FILE = /([\w$]+)\.e\(\s*("[^"\n]*"|\d\w*)?([^()]*)\)/g

const LOADED_ID = /\.e\(\s*(?:\/\*[^]*?\*\/\s*)?("[^"\n]*"|\d\w*)/g

/** `.then(n.bind(n,"./Dialog.js"))` or `.then(()=>n("./Dialog.js"))`, with the name of what loads the module. */
const LOAD_MODULE_NEXT =
  /\.then\(\s*(?:(?:\(\)\s*=>|function\s*\(\)\s*\{\s*return\b)[\s(]*)?([\w$]+)(?:\.t)?(?:\.bind\(|\(\s*["'`])/y

const FILE_ID = /"[^"\n]*"|\d\w*/g

/** `\"`, or a letter by its number, as in `\xfc`, `\u00fc`, and `\u{fc}`. */
const ESCAPE = /\\(?:x([\da-fA-F]{2})|u([\da-fA-F]{4})|u\{([\da-fA-F]{1,5})\}|(.))/g

/** Finds everything between two quotes of a kind. That includes text between two strings, which is never a module's name. */
const QUOTED = [
  /"((?:[^"\\\n]|\\.){1,5000})(?=")/g,
  /'((?:[^'\\\n]|\\.){1,5000})(?=')/g,
  /`((?:[^`\\\n]|\\.){1,5000})(?=`)/g
]

/** Tables in the start script that say what the files of each ID are called. They change with every edit to any file. */
const FILE_TABLE = /([\w$]+)\.(u|miniCssF|k|h|f\.miniCss)\s*=(?=\s*(?:function\b|\(?[\w$#,\s]*\)?\s*=>))/g

/** What the names in a table end with. */
const NAMED_BY = new Map([
  ["u", ".js"],
  ["miniCssF", ".css"],
  ["k", ".css"]
])

const BUILD_HASH = /^\s*(?:function\s*\(\)\s*\{\s*return|\(\)\s*=>)\s*\(?\s*"[\da-f]{8,}"\s*\)?\s*;?\s*\}?\s*$/
const IDS_WITH_STYLES = /\{\s*(?:"[^"\n]+"|[\w$]+)\s*:\s*1(?:\s*,\s*(?:"[^"\n]+"|[\w$]+)\s*:\s*1)*\s*,?\s*\}/

const ID_WITH_STYLES = /"[^"\n]+"|[\w$]+(?=\s*:)/g

/** One entry of such a table: `8:"card"`, `8===e?"card.css"`, or `if(8===e)return"card.css"`. */
const TABLE_ENTRY = /(?:"([^"\n]+)"|([\w$]+))\s*(?::|===\s*[\w$#]+\s*(?:\?|\)\s*return))\s*"([^"\n]+)"/g

/** The last line of a file, with the name of a file that no story loads. */
const SOURCE_MAP_LINK = /(?:\/\/|\/\*)# sourceMappingURL=[^\s"'`*]*(?:\*\/)?\s*$/

/** The files that belong together, because they add their modules to the same list. */
interface Bundle {
  /** The code of each module. Two files can have a copy of the same one, with other names for the variables. */
  codeById: Map<string, Set<string>>
  /** The IDs of the files, which the bundler uses to load them. */
  fileIds: Set<string>
  modulesByFile: Map<string, readonly string[]>
  /** What the page runs besides, by file. */
  toRun: Map<string, string>
  /** A file whose modules can't be told apart. */
  unreadable: string | null
}

interface ModulesStart {
  listName: string
  fileIds: readonly string[]
  /** Where the first module starts. */
  index: number
}

/** The script that starts the page, without the names of the files in it. */
interface StartScript {
  text: string
  /** The parts that name the styles of each ID. */
  styleTables: readonly string[]
  /** The IDs that have styles. Null when the script doesn't say. */
  idsWithStyles: readonly string[] | null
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

/** A text without the IDs of files, and those. */
interface WithoutFileIds {
  text: string
  ids: readonly string[]
}

interface StoryLine extends WithoutFileIds {
  storyFile: string
}

interface ListModule extends WithoutFileIds {
  lines: readonly StoryLine[]
}

const nameModule = (id: string) => `module ${id}`

/**
 * Takes apart a build that keeps many modules in one file. Returns the reason when it can't be certain of something, and null
 * if no file has such modules.
 */
export async function readModulesInFiles(options: {
  page: string
  files: readonly string[]
  /** The scripts and styles, by path. */
  texts: ReadonlyMap<string, string>
  storyFiles: ReadonlySet<string>
  hashFiles(this: void, files: readonly string[]): Promise<ReadonlyMap<string, string>>
}): Promise<FinishedStorybook | { reason: string } | null> {
  const { page, files, storyFiles, hashFiles } = options
  const texts = new Map([...options.texts].map(([file, text]) => [file, text.replace(SOURCE_MAP_LINK, "")]))
  const found = findBundle(texts, storyFiles)

  if (!found) {
    return null
  }

  const [listName, bundle] = found
  const { codeById, modulesByFile, toRun } = bundle
  const doubt = findDoubt(bundle, storyFiles)

  if (doubt !== null) {
    return { reason: doubt }
  }

  const read = readNames(files)
  const pageFiles = new Set(read(page).files)
  const otherStarts: string[] = []
  const starts: StartScript[] = []

  const otherTexts = [...texts].flatMap(([file, text]): [string, string][] => {
    if (modulesByFile.has(file)) {
      return []
    }

    // Only the script that starts the page knows the list as well, or one that starts something else, such as a web worker.
    if (file.endsWith(".css") || toRun.has(file) || !text.includes(listName.slice(listName.lastIndexOf(".") + 1))) {
      return [[file, toRun.get(file) ?? text]]
    }

    if (!pageFiles.has(file)) {
      otherStarts.push(file)

      return [[file, text]]
    }

    const start = takeFileTables(text.slice(findNextCode(text, 0)))
    starts.push(start)

    return [[file, start.text]]
  })

  const stylesById = findStyles(
    files,
    starts.flatMap(({ styleTables }) => styleTables)
  )

  const linkedStyles = new Set([...stylesById.values()].flat())
  const hasOtherStyles = files.some((file) => file.endsWith(".css") && !linkedStyles.has(file))
  const saysWhatHasStyles = starts.length > 0 && starts.every(({ idsWithStyles }) => idsWithStyles !== null)
  const idsWithStyles = new Set(starts.flatMap((start) => start.idsWithStyles ?? []))

  // An ID only goes when it's clear what it stands for: the modules in its file count by themselves, but its styles have to
  // be known.
  const isFileId = (id: string) =>
    stylesById.has(id) || (bundle.fileIds.has(id) && !idsWithStyles.has(id) && (saysWhatHasStyles || !hasOtherStyles))

  const findStylesOf = (ids: readonly string[]) => ids.flatMap((id) => stylesById.get(id) ?? [])

  const readPiece = (text: string, styles: readonly string[] = []): Piece => {
    const { content, files: names } = read(text)

    return { hash: hashBytes(content), uses: [...styles, ...names, ...findModuleNames(text, codeById)] }
  }

  const storyLists = new Map<string, StoryList>()
  const linesByStoryFile = new Map<string, Piece[]>([...storyFiles].map((file) => [file, []]))

  const modules = [...codeById].map(([id, codes]) => {
    const versions = [...codes].map((code) => {
      const list = LIST_NAME.test(id) ? takeListLines(code, storyFiles, isFileId) : null
      const { text, ids } = takeLoadedFiles(list?.text ?? code, isFileId)

      for (const line of list?.lines ?? []) {
        linesByStoryFile.get(line.storyFile)?.push(readPiece(line.text, findStylesOf(line.ids)))
      }

      if (list && list.lines.length > 0) {
        storyLists.set(nameModule(id), {
          // Each file is there with and without its ending.
          storyFiles: [...new Set(list.lines.map(({ storyFile }) => storyFile))],
          whole: readPiece(code, findStylesOf([...list.ids, ...list.lines.flatMap(({ ids }) => ids)]))
        })
      }

      return readPiece(text, findStylesOf([...(list?.ids ?? []), ...ids]))
    })

    const hashes = new Set(versions.map(({ hash }) => hash))

    return [
      nameModule(id),
      { hash: [...hashes].toSorted().join(), uses: versions.flatMap(({ uses }) => uses) }
    ] as const
  })

  const pieces = new Map<string, Piece>([
    ...modules,
    ...otherTexts.map(([file, text]) => [file, readPiece(text)] as const),
    // Other files can name one of these, which alone says nothing about the modules in it.
    ...[...modulesByFile.keys()].map((file) => [file, { hash: "", uses: [] }] as const)
  ])

  const pagePiece = readPiece(page)

  const usedNames = new Set(
    [pagePiece, ...pieces.values(), ...[...linesByStoryFile.values()].flat()].flatMap(({ uses }) => uses)
  )

  const otherFiles = await hashFiles([...usedNames].filter((name) => !pieces.has(name)))

  return {
    page: pagePiece,
    storyFiles: new Map(
      [...linesByStoryFile].map(([file, lines]) => [
        file,
        { hash: lines.map(({ hash }) => hash).join(), uses: [nameModule(file), ...lines.flatMap(({ uses }) => uses)] }
      ])
    ),
    storyLists,
    pieces: new Map([...pieces, ...[...otherFiles].map(([file, hash]) => [file, { hash, uses: [] }] as const)]),
    modulesByFile,
    otherStarts,
    judgeUnused(names) {
      const unused = new Set(names)
      const id = [...codeById.keys()].find((name) => unused.has(nameModule(name)))

      // Bundlers leave out what nobody uses, so something uses this module in a way that isn't known here. The same goes for
      // styles. Any other file can be one that was only copied, and a run notices when a story asks for it. That wouldn't be
      // enough for a style sheet, because a new one can appear without a change to any script.
      return id === undefined
        ? { everyStory: names.filter((name) => name.endsWith(".css")) }
        : { reason: `Refracto can’t tell which stories use ${id}` }
    }
  }
}

/** Finds the bundle with the stories. A copied script can be another one. */
function findBundle(
  texts: ReadonlyMap<string, string>,
  storyFiles: ReadonlySet<string>
): [listName: string, bundle: Bundle] | null {
  const bundles = new Map<string, Bundle>()

  for (const [file, text] of texts) {
    const start = file.endsWith(".css") ? null : findModules(text)

    if (!start) {
      continue
    }

    const { listName, fileIds, index } = start

    const bundle: Bundle = bundles.get(listName) ?? {
      codeById: new Map(),
      fileIds: new Set(),
      modulesByFile: new Map(),
      toRun: new Map(),
      unreadable: null
    }

    bundles.set(listName, bundle)

    for (const id of fileIds) {
      bundle.fileIds.add(id)
    }

    addModules(bundle, file, text, index)
  }

  const countStories = ({ codeById }: Bundle) => [...storyFiles].filter((file) => codeById.has(file)).length

  return (
    [...bundles]
      .toSorted(([, a], [, b]) => countStories(b) - countStories(a) || b.codeById.size - a.codeById.size)
      .at(0) ?? null
  )
}

/** Finds where the first module starts. Returns null for a script without any. */
function findModules(script: string): ModulesStart | null {
  const start = findNextCode(script, 0)

  for (const pattern of LISTS) {
    pattern.lastIndex = start
    const listName = pattern.exec(script)?.[1]
    MODULES_START.lastIndex = pattern.lastIndex
    const ids = listName === undefined ? undefined : MODULES_START.exec(script)?.[1]

    if (listName !== undefined && ids !== undefined) {
      return { listName, fileIds: readFileIds(ids), index: MODULES_START.lastIndex }
    }
  }

  return null
}

/** Takes the modules out of a file, and adds them to the others. */
function addModules(bundle: Bundle, file: string, text: string, start: number): void {
  const { codeById, modulesByFile, toRun } = bundle
  const ids: string[] = []
  let index = findNextCode(text, start)

  while (text[index] !== "}") {
    MODULE_NAME.lastIndex = index
    const name = MODULE_NAME.exec(text)
    const nameEnd = findNextCode(text, MODULE_NAME.lastIndex)
    const codeStart = text[nameEnd] === ":" ? findNextCode(text, nameEnd + 1) : nameEnd
    const end = name && findEndOfValue(text, codeStart)

    if (!name || end === null || !",}".includes(text[end] ?? "-")) {
      bundle.unreadable = file

      return
    }

    const id = removeEscapes(name[1] ?? name[2] ?? name[3]!)
    codeById.set(id, (codeById.get(id) ?? new Set()).add(text.slice(codeStart, end)))
    ids.push(id)
    index = findNextCode(text, text[end] === "," ? end + 1 : end)
  }

  const rest = text.slice(index)

  if (NOTHING_TO_RUN.test(rest)) {
    modulesByFile.set(file, ids.map(nameModule))
  } else {
    toRun.set(file, rest.replace(FILES_TO_WAIT_FOR, ".O(0,[]"))
  }
}

/** Finds something in the modules that means that names don't lead from one to the next. */
function findDoubt({ codeById, unreadable }: Bundle, storyFiles: ReadonlySet<string>): string | null {
  if (unreadable !== null) {
    return `Refracto can’t read ${unreadable} in this Storybook`
  }

  if ([...codeById.keys()].some((id) => /^\d+$/.test(id))) {
    return "the modules in this Storybook have numbers instead of names"
  }

  if ([...codeById.values()].some((codes) => [...codes].some((code) => CODE_IN_STRING.test(code)))) {
    return "this Storybook was built for development, with its code in strings"
  }

  const missing = [...storyFiles].find((file) => !codeById.has(file))

  return missing === undefined ? null : `Refracto can’t find ${missing} in the finished Storybook`
}

/** Takes the lines of the story files out of a list, and the IDs of files out of the other lines. */
function takeListLines(code: string, storyFiles: ReadonlySet<string>, isFileId: (id: string) => boolean): ListModule {
  const lines: StoryLine[] = []
  const ids: string[] = []

  const text = code.replaceAll(
    LIST_LINE,
    (_line, start: string, quotedId: string, type: string | undefined, end: string) => {
      const lineIds = readFileIds(`${type ?? ""}${end}`).filter(isFileId)

      // How many files there are says nothing about the module, so the commas between them go, too.
      const rest = end.replaceAll(FILE_ID, (id) => (isFileId(readFileId(id)) ? "" : id)).replaceAll(/[\s,]+/g, ",")

      const lineText = `${start}${type ?? ""}${rest}],`
      const storyFile = removeEscapes(quotedId)

      if (storyFiles.has(storyFile)) {
        lines.push({ storyFile, text: lineText, ids: lineIds })

        return ""
      }

      ids.push(...lineIds)

      return lineText
    }
  )

  return { text, ids, lines }
}

/** Takes out the IDs of the files that a module loads on demand, before it goes on with another module in them. */
function takeLoadedFiles(code: string, isFileId: (id: string) => boolean): WithoutFileIds {
  const loader = PARAMETERS.exec(code)?.[1]?.split(",")[2]?.trim()

  const text = code.replaceAll(LOAD_FILES, (whole: string, many?: string, one?: string, index = 0) => {
    const calls = [...(many ?? one!).matchAll(LOAD_FILE)]
    LOAD_MODULE_NEXT.lastIndex = index + whole.length
    const names = [LOAD_MODULE_NEXT.exec(code)?.[1], ...calls.map(([, name]) => name)]
    const isKnown = calls.every(([, , id, more]) => id !== undefined && isFileId(readFileId(id)) && more === "")

    return loader !== undefined && isKnown && names.every((name) => name === loader) ? `${loader}.e()` : whole
  })

  // The styles of a file count for anything that looks like a call to load it.
  return { text, ids: [...code.matchAll(LOADED_ID)].map(([, id]) => readFileId(id!)) }
}

/** Takes the names of the files out of the script that loads them. The files themselves count for the stories that use them. */
function takeFileTables(script: string): StartScript {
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
    styleTables: tables.filter(({ name }) => name === "miniCssF" || name === "k").map(({ value }) => value),
    idsWithStyles: findIdsWithStyles(tables)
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

/** Finds the IDs of the files that have styles. Returns null when that isn't certain. */
function findIdsWithStyles(tables: readonly FileTable[]): string[] | null {
  const loading = tables.find(({ name }) => name === "f.miniCss")
  const list = loading && IDS_WITH_STYLES.exec(loading.value)?.[0]

  // Rspack's own way to load styles, `k`, has no such list.
  if (tables.length === 0 || tables.some(({ name }) => name === "k") || (loading && list === undefined)) {
    return null
  }

  return [...(list ?? "").matchAll(ID_WITH_STYLES)].map(([id]) => readFileId(id))
}

/** Finds the styles that the page loads for each ID. */
function findStyles(files: readonly string[], tables: readonly string[]): Map<string, readonly string[]> {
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

/** Finds the modules that a text mentions, in the order it does. A list that the text can use many times counts twice. */
function findModuleNames(text: string, codeById: ReadonlyMap<string, unknown>): string[] {
  const found: [index: number, name: string][] = []

  for (const pattern of QUOTED) {
    // One by one, because a module can be a data file with millions of quoted words.
    for (const { 0: whole, 1: quoted, index } of text.matchAll(pattern)) {
      const id = removeEscapes(quoted!)

      if (!codeById.has(id)) {
        continue
      }

      found.push([index, nameModule(id)])
      CALLED_AT_ONCE.lastIndex = index + whole.length

      if (LIST_NAME.test(id) && !CALLED_AT_ONCE.test(text)) {
        found.push([index, nameModule(id)])
      }
    }
  }

  return found.toSorted(([a], [b]) => a - b).map(([, name]) => name)
}

function readFileIds(list: string): string[] {
  return [...list.matchAll(FILE_ID)].map(([id]) => readFileId(id))
}

/** Reads `"card"`, `card`, `1000`, or `1e3`, which is a shorter way to write the same number. */
function readFileId(id: string): string {
  if (id.startsWith('"')) {
    return id.slice(1, -1)
  }

  return /^\d/.test(id) ? String(Number(id)) : id
}

function removeEscapes(quoted: string): string {
  return quoted.replaceAll(ESCAPE, (_escape, short?: string, long?: string, any?: string, character?: string) => {
    const number = short ?? long ?? any

    return number === undefined ? character! : String.fromCodePoint(Number.parseInt(number, 16))
  })
}
