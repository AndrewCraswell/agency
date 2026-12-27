import { hashBytes } from "../../hash.ts"
import { readNames, type FinishedStorybook, type Piece, type StoryList } from "./pieces.ts"
import { findEndOfValue, findNextCode, findPatterns } from "./scriptText.ts"

/*
 * webpack and Rspack put many modules into one file: `push([["8y"],{"./src/Button.tsx"(e,t,n){…}}])`. Each has its path as a
 * name. Which modules share a file depends on the size of all of them, so only the modules count here, and not the files.
 *
 * One module has a list with a line for each story file: `"./Button.stories.tsx":["./src/Button.stories.tsx",["8y"]]`. The line
 * says which module it is, and the IDs of the files that the page needs for it.
 *
 * All text counts as it is, and so do those IDs, except for one thing. The bundler sometimes makes several files with the
 * same content, and it's chance which of them a line gets. So one ID stands for all of those.
 */

/**
 * The list that all files of a bundle add their modules to: `(self.list=self.list||[])`, `(self.list||=[])` if the app only
 * supports newer browsers, or `(Array.isArray(self.list)?self.list:self.list=[])`.
 */
const LISTS = [
  /(?:["']use strict["'];\s*)?\(([\w$.]+(?:\["[^"\n]+"\])?)\s*=\s*\1\s*\|\|\s*\[\s*\]\s*\)/y,
  /(?:["']use strict["'];\s*)?\(Array\.isArray\(([\w$.]+(?:\["[^"\n]+"\])?)\)\s*\?\s*\1\s*:\s*\(?\1\s*=\s*\[\s*\]\s*\)?\s*\)/y,
  /(?:["']use strict["'];\s*)?\(([\w$.]+(?:\["[^"\n]+"\])?)\s*\|\|=\s*\[\s*\]\s*\)/y
]

/** `.push([["8y"],{`, with the IDs of the file. */
const MODULES_START = /\.push\(\s*\[\s*\[([^\]]*)\]\s*,\s*\{/y

const MODULE_NAME = /(?:"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|([\w$]+))(?=\s*(?:[(:]|\/\*))/y

/** What follows the modules in a file that has nothing to run. */
const NOTHING_TO_RUN = /^\s*\}\s*\]\s*\)\s*;?\s*$/

/** A development build keeps the code of each module in a string. */
const CODE_IN_STRING = /^[^{]{0,200}\{\s*(?:["']use strict["'];\s*)?eval\(/

/** The bundler's name for a module with a list of files to choose from while the page runs. */
const LIST_NAME = / lazy recursive\b/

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

const FILE_ID = /"[^"\n]*"|\d\w*/g
const NUMBER = /(?<![\w$])\d\w*/g
const WORD = /[\w$]+/g

/** `\"`, or a letter by its number, as in `\xfc`, `\u00fc`, and `\u{fc}`. */
const ESCAPE = /\\(?:x([\da-fA-F]{2})|u([\da-fA-F]{4})|u\{([\da-fA-F]{1,5})\}|(.))/g

const QUOTES = [`"`, "'", "`"]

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

/** The last line of a file, with the name of a file that no story loads. */
const SOURCE_MAP_LINK = /(?:\/\/|\/\*)# sourceMappingURL=[^\s"'`*]*(?:\*\/)?\s*$/

/** The files that belong together, because they add their modules to the same list. */
interface Bundle {
  /** The code of each module. Two files can have a copy of the same one, with other names for the variables. */
  codeById: Map<string, Set<string>>
  modulesByFile: Map<string, readonly string[]>
  /** The same for all files, with what only some of the rules need. */
  contents: Map<string, FileContent>
  /** What the page runs besides, by file. */
  toRun: Map<string, string>
  /** A file whose modules can't be told apart. */
  unreadable: string | null
}

interface FileContent {
  ids: readonly string[]
  /** Its code of each module, by the name of the module. */
  modules: ReadonlyMap<string, string>
  hash: string
}

interface ModulesStart {
  listName: string
  /** The IDs of the file. */
  ids: readonly string[]
  /** Where the first module starts. */
  index: number
}

/** The script that starts the page, without the names of the files in it. */
interface StartScript {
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
  const findModuleNames = createModuleFinder(codeById)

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

  const findStylesOf = (ids: readonly string[]) => ids.flatMap((id) => stylesById.get(id) ?? [])

  // The styles of a file count by themselves, but only when it's known which ones those are. If not, only the ID shows a change.
  const placedFiles = new Set([...pageFiles, ...[...stylesById.values()].flat()])
  const loadsStyles = starts.length === 0 || starts.some(({ text }) => text.includes("stylesheet"))
  const knowsStyles = !loadsStyles || files.every((file) => !file.endsWith(".css") || placedFiles.has(file))
  const knowsLoading = knowsStyles && starts.length > 0 && starts.every(({ text }) => hasOnlyKnownLoaders(text))
  const effects = knowsLoading ? findEffects(bundle, starts) : new Map<string, string>()

  const readPiece = (text: string, styles: readonly string[] = []): Piece => {
    const { content, files: names } = read(text)

    return { hash: hashBytes(content), uses: [...styles, ...names, ...findModuleNames(text)] }
  }

  const storyLists = new Map<string, StoryList>()
  const linesByStoryFile = new Map<string, Piece[]>([...storyFiles].map((file) => [file, []]))

  const modules = [...codeById].map(([id, codes]) => {
    const versions = [...codes].map((code) => {
      const list = LIST_NAME.test(id) ? takeListLines(code, storyFiles, effects) : null
      const loadedIds = [...code.matchAll(LOADED_ID)].map(([, id]) => readFileId(id!))

      for (const line of list?.lines ?? []) {
        linesByStoryFile.get(line.storyFile)?.push(readPiece(line.text, findStylesOf(line.ids)))
      }

      if (list && list.lines.length > 0) {
        storyLists.set(nameModule(id), {
          // Each file is there with and without its ending.
          storyFiles: [...new Set(list.lines.map(({ storyFile }) => storyFile))],
          whole: readPiece(list.whole, findStylesOf([...list.ids, ...list.lines.flatMap(({ ids }) => ids)]))
        })
      }

      return readPiece(list?.text ?? code, findStylesOf([...(list?.ids ?? []), ...loadedIds]))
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
      const unusedIds = [...codeById.keys()].filter((id) => unused.has(nameModule(id)))

      const scripts = [
        ...toRun.values(),
        ...starts.map(({ text }) => text),
        ...otherStarts.map((file) => texts.get(file)!)
      ]

      const leftovers = unusedIds.length > 0 ? findLeftovers(bundle, unused, [page, ...scripts]) : new Set<string>()
      const id = unusedIds.find((name) => !leftovers.has(nameModule(name)))

      // Apart from such files, bundlers leave out what nobody uses. So something uses this module in a way that isn't known here.
      // The same goes for styles. Any other file can be one that was only copied, and a run notices when a story asks for it.
      // That wouldn't be enough for a style sheet, because a new one can appear without a change to any script.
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

    const { listName } = start

    const bundle: Bundle = bundles.get(listName) ?? {
      codeById: new Map(),
      modulesByFile: new Map(),
      contents: new Map(),
      toRun: new Map(),
      unreadable: null
    }

    bundles.set(listName, bundle)

    addModules(bundle, file, text, start)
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
      return { listName, ids: readFileIds(ids), index: MODULES_START.lastIndex }
    }
  }

  return null
}

/** Takes the modules out of a file, and adds them to the others. */
function addModules(bundle: Bundle, file: string, text: string, start: ModulesStart): void {
  const { codeById, modulesByFile, contents, toRun } = bundle
  const modules = new Map<string, string>()
  let index = findNextCode(text, start.index)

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
    const code = text.slice(codeStart, end)
    codeById.set(id, (codeById.get(id) ?? new Set()).add(code))
    modules.set(nameModule(id), code)
    index = findNextCode(text, text[end] === "," ? end + 1 : end)
  }

  const rest = text.slice(index)
  contents.set(file, { ids: start.ids, modules, hash: hashBytes(text.slice(start.index)) })

  if (NOTHING_TO_RUN.test(rest)) {
    modulesByFile.set(file, [...modules.keys()])
  } else {
    toRun.set(file, rest)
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

/**
 * Finds what each file is loaded by. Besides its own ID, a file has those of smaller files that it includes, so that the page
 * doesn't load them again. Files with the same modules include each other.
 */
function findOwnIds({ contents }: Bundle): ReadonlyMap<string, readonly string[]> {
  const shortest = new Map<string, number>()

  for (const { ids } of contents.values()) {
    for (const id of ids) {
      shortest.set(id, Math.min(ids.length, shortest.get(id) ?? ids.length))
    }
  }

  return new Map([...contents].map(([file, { ids }]) => [file, ids.filter((id) => shortest.get(id) === ids.length)]))
}

/**
 * Whether the start script loads files only in the ways of webpack and Rspack. Anything else gets the ID of each file, too, and
 * could do something for some of them, such as `e<8&&…`. No search for an ID finds all ways to write that. An escape could be a
 * part of an ID, so a script with one isn't known either.
 */
function hasOnlyKnownLoaders(script: string): boolean {
  const set = [...script.matchAll(LOADING_SET)].map(([, name]) => name!)

  return (
    ["e", "f"].every((name) => set.includes(name)) &&
    new Set(set).size === set.length &&
    !/\\[xu]/.test(script) &&
    [...script.matchAll(LOADER_LIST)].every(([, known]) => known !== undefined)
  )
}

/**
 * Finds what it does to load the file of each ID, because the same files can have other IDs in the next build. Loading a file
 * runs some code or adds modules, and an app can look up which ones are there. What a module does counts by itself, except
 * that two files can have different versions of one. Then it depends on the files, and their order, which one a story gets.
 *
 * Leaves out each ID that can mean more than that. A known loader can have a rule for an ID, such as for packages that several
 * apps share. Any mention of the ID counts as one, and so does a pattern that fits it, because webpack
 * and Rspack write 5, 6, and 7 as `[5-7]`.
 */
function findEffects(bundle: Bundle, starts: readonly StartScript[]): ReadonlyMap<string, string> {
  const { codeById, contents, toRun } = bundle
  const sameEverywhere = new Set([...codeById].flatMap(([id, codes]) => (codes.size === 1 ? [nameModule(id)] : [])))
  const ownIds = findOwnIds(bundle)
  const groups = Map.groupBy(ownIds.keys(), (file) => JSON.stringify(ownIds.get(file)!.toSorted()))
  const startText = starts.map(({ text }) => text).join("\n")
  const startWords = new Set([...startText.matchAll(WORD)].map(([word]) => readFileId(word)))
  const patterns = findPatterns(startText)

  // An ID with a special letter or an escape can look different in each file, such as `"über"`, `über`, and `"\xfcber"`.
  const hasRule = (id: string) =>
    /[^ -~]|\\/.test(id) ||
    startWords.has(id) ||
    QUOTES.some((quote) => startText.includes(quote + id + quote)) ||
    patterns === null ||
    patterns.some((pattern) => pattern.test(id))

  const describeFile = (file: string): string => {
    const { hash, modules } = contents.get(file)!

    return toRun.has(file)
      ? hash
      : hashBytes(
          JSON.stringify([...modules].map(([name, code]) => (sameEverywhere.has(name) ? [name] : [name, code])))
        )
  }

  return new Map(
    [...groups.values()].flatMap((files) => {
      const ids = ownIds.get(files[0]!)!
      const effects = new Set(files.map(describeFile))

      // Files that include each other have the same IDs, and nothing says which ID belongs to which of them.
      return files.length === ids.length && effects.size === 1 && !ids.some(hasRule)
        ? ids.map((id) => [id, [...effects][0]!] as const)
        : []
    })
  )
}

/** Takes the lines of the story files out of a list. */
function takeListLines(
  code: string,
  storyFiles: ReadonlySet<string>,
  effects: ReadonlyMap<string, string>
): ListModule {
  const lines: StoryLine[] = []
  const otherIds: string[] = []

  const describeFiles = (end: string) =>
    end.replaceAll(LIST_OF_IDS, (list) => JSON.stringify(readFileIds(list).map((id) => effects.get(id) ?? id)))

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

/**
 * Finds the modules that nothing can run. The bundler makes a file for every `import()` in the source. When it then removes
 * the code around one, because nobody runs that, the file stays.
 *
 * Any mention of a file's ID counts as a use, wherever the ID can stand for a file. If a module works out an ID while the page
 * runs, it can be that of any file, so there are no leftovers. A story that still loads one asks for a file that nobody
 * expects, and a run doesn't keep the result of such a story.
 */
function findLeftovers(bundle: Bundle, unused: ReadonlySet<string>, scripts: readonly string[]): ReadonlySet<string> {
  const { codeById, contents } = bundle
  const codes = [...codeById].flatMap(([id, versions]) => [...versions].map((code) => ({ id, code })))
  const { lists = [], others = [] } = Object.groupBy(codes, ({ id }) => (LIST_NAME.test(id) ? "lists" : "others"))

  if (others.some(({ code }) => worksOutFileId(code))) {
    return new Set()
  }

  const text = [...scripts, ...lists.map(({ code }) => code)].join("\n")

  const usedIds = new Set([
    ...[...text.matchAll(NUMBER)].map(([number]) => readFileId(number)),
    ...others.flatMap(({ code }) => [...code.matchAll(LOADED_ID)].map(([, id]) => readFileId(id!)))
  ])

  const isUsed = (id: string) => usedIds.has(id) || QUOTES.some((quote) => text.includes(quote + id + quote))
  const ownIds = findOwnIds(bundle)
  const isLeftover = (file: string) => unused.has(file) && !ownIds.get(file)!.some(isUsed)
  const { left = [], used = [] } = Object.groupBy(contents.keys(), (file) => (isLeftover(file) ? "left" : "used"))
  const modulesOf = (files: readonly string[]) => files.flatMap((file) => [...contents.get(file)!.modules.keys()])
  const usedModules = new Set(modulesOf(used))

  return new Set(modulesOf(left).filter((name) => !usedModules.has(name)))
}

/**
 * Whether a module can load a file whose ID isn't in its code, as in `n.e(id)`. An app can do that with
 * `__webpack_chunk_load__`. The third thing that a module gets loads modules and files. When it isn't certain what that is
 * called, everything that looks like such a call counts.
 */
function worksOutFileId(code: string): boolean {
  const [, only, list = only] = PARAMETERS.exec(code) ?? []
  const names = list?.split(",").map((name) => name.trim())

  if (names && names.length < 3) {
    return false
  }

  const loader = names ? String.raw`(?<![\w$.])${names[2]!.replaceAll("$", String.raw`\$`)}\s*` : ""
  const fixedId = String.raw`\s*\(\s*(?:/\*[^]*?\*/\s*)?(?:"[^"\n]*"|\d\w*)\s*[,)]`

  return new RegExp(String.raw`${loader}\.\s*[eu](?![\w$])(?!${fixedId})`).test(code)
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
function createModuleFinder(codeById: ReadonlyMap<string, unknown>): (text: string) => string[] {
  // The name of a module can be a whole image, and a letter in it can take six characters, as in `\u00fc`. Without any limit,
  // a data file with one long text would take too much memory.
  const longest = [...codeById.keys()].reduce((length, id) => Math.max(length, id.length * 6), 5000)

  // Finds everything between two quotes of a kind. That includes text between two strings, which is never a module's name.
  const quoted = QUOTES.map(
    (quote) => new RegExp(String.raw`${quote}((?:[^${quote}\\\n]|\\.){1,${longest}})(?=${quote})`, "g")
  )

  return (text) => {
    const found: [index: number, name: string][] = []

    for (const pattern of quoted) {
      // One by one, because a module can be a data file with millions of quoted words.
      for (const { 0: whole, 1: content, index } of text.matchAll(pattern)) {
        const id = removeEscapes(content!)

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
