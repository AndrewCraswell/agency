import { hashBytes } from "../../../hash.ts"
import { findEndOfValue, findNextCode } from "../scriptText.ts"
import { nameModule, readFileIds, removeEscapes } from "./names.ts"

/*
 * How webpack and Rspack write the files with modules. A new version of one of them can need a change here.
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

/** The files that belong together, because they add their modules to the same list. */
export interface Bundle {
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

/** Finds the bundle with the stories. A copied script can be another one. */
export function findBundle(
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
export function findDoubt({ codeById, unreadable }: Bundle, storyFiles: ReadonlySet<string>): string | null {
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
export function findOwnIds({ contents }: Bundle): ReadonlyMap<string, readonly string[]> {
  const shortest = new Map<string, number>()

  for (const { ids } of contents.values()) {
    for (const id of ids) {
      shortest.set(id, Math.min(ids.length, shortest.get(id) ?? ids.length))
    }
  }

  return new Map([...contents].map(([file, { ids }]) => [file, ids.filter((id) => shortest.get(id) === ids.length)]))
}
