import { findLoadedIds, isEmptyList, isList, worksOutFileId } from "./moduleCode.ts"
import { findOwnIds, type Bundle } from "./moduleFiles.ts"
import { nameModule, QUOTES, readFileId } from "./names.ts"

const NUMBER = /(?<![\w$])\d\w*/g

/** Says what it means that nothing leads to some modules and files. The scripts are those that load files by themselves. */
export function judgeUnused(
  bundle: Bundle,
  names: readonly string[],
  scripts: readonly string[]
): { everyStory: readonly string[] } | { reason: string } {
  const unused = new Set(names)

  // An empty list stays when the code around the `require(name)` goes, because the minifier only does that afterwards.
  const unusedIds = [...bundle.codeById].flatMap(([id, codes]) =>
    unused.has(nameModule(id)) && ![...codes].every((code) => isEmptyList(id, code)) ? [id] : []
  )

  const leftovers = unusedIds.length > 0 ? findLeftovers(bundle, unused, scripts) : new Set<string>()
  const id = unusedIds.find((name) => !leftovers.has(nameModule(name)))

  // Apart from those, bundlers leave out what nobody uses. So something uses this module in a way that isn't known here.
  // The same goes for styles. Any other file can be one that was only copied, and a run notices when a story asks for it.
  // That wouldn't be enough for a style sheet, because a new one can appear without a change to any script.
  return id === undefined
    ? { everyStory: names.filter((name) => name.endsWith(".css")) }
    : { reason: `Refracto can’t tell which stories use ${id}` }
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
  const { lists = [], others = [] } = Object.groupBy(codes, ({ id }) => (isList(id) ? "lists" : "others"))

  if (others.some(({ code }) => worksOutFileId(code))) {
    return new Set()
  }

  const text = [...scripts, ...lists.map(({ code }) => code)].join("\n")

  const usedIds = new Set([
    ...[...text.matchAll(NUMBER)].map(([number]) => readFileId(number)),
    ...others.flatMap(({ code }) => findLoadedIds(code))
  ])

  const isUsed = (id: string) => usedIds.has(id) || QUOTES.some((quote) => text.includes(quote + id + quote))
  const ownIds = findOwnIds(bundle)
  const isLeftover = (file: string) => unused.has(file) && !ownIds.get(file)!.some(isUsed)
  const { left = [], used = [] } = Object.groupBy(contents.keys(), (file) => (isLeftover(file) ? "left" : "used"))
  const modulesOf = (files: readonly string[]) => files.flatMap((file) => [...contents.get(file)!.modules.keys()])
  const usedModules = new Set(modulesOf(used))

  return new Set(modulesOf(left).filter((name) => !usedModules.has(name)))
}
