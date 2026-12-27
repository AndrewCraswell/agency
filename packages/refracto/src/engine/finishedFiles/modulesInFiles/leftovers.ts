import { findLoadedIds, isEmptyList, isList } from "./moduleCode.ts"
import { findOwnIds, type Bundle } from "./moduleFiles.ts"
import { nameModule, QUOTES, readFileId } from "./names.ts"

const NUMBER = /(?<![\w$])\d\w*/g

/** Says what it means that nothing leads to some modules and files. */
export function judgeUnused(
  { codeById }: Bundle,
  names: readonly string[],
  leftovers: ReadonlySet<string>
): { everyStory: readonly string[] } | { reason: string } {
  const unused = new Set(names)

  // An empty list stays when the code around the `require(name)` goes, because the minifier only does that afterwards.
  const id = [...codeById].find(([name, codes]) => {
    const module = nameModule(name)

    return unused.has(module) && !leftovers.has(module) && ![...codes].every((code) => isEmptyList(name, code))
  })?.[0]

  // Apart from those, bundlers leave out what nobody uses. So something uses this module in a way that isn't known here.
  // The same goes for styles. Any other file can be one that was only copied, and a run notices when a story asks for it.
  // That wouldn't be enough for a style sheet, because a new one can appear without a change to any script.
  return id === undefined
    ? { everyStory: names.filter((name) => name.endsWith(".css")) }
    : { reason: `Refracto can’t tell which stories use ${id}` }
}

/**
 * Finds the modules in files that nothing loads. The bundler makes a file for every `import()` in the source. When it then
 * removes the code around one, because nobody runs that, the file stays.
 *
 * Any mention of a file's ID counts as a use, wherever the ID can stand for a file, and so does its name. Only a module that
 * works out an ID while the page runs can still load one. The scripts are those that load files by themselves.
 */
export function findLeftovers(
  bundle: Bundle,
  usedNames: ReadonlySet<string>,
  scripts: readonly string[]
): ReadonlySet<string> {
  const { codeById, contents } = bundle
  const codes = [...codeById].flatMap(([id, versions]) => [...versions].map((code) => ({ id, code })))
  const { lists = [], others = [] } = Object.groupBy(codes, ({ id }) => (isList(id) ? "lists" : "others"))
  const text = [...scripts, ...lists.map(({ code }) => code)].join("\n")

  const usedIds = new Set([
    ...[...text.matchAll(NUMBER)].map(([number]) => readFileId(number)),
    ...others.flatMap(({ code }) => findLoadedIds(code))
  ])

  const isUsed = (id: string) => usedIds.has(id) || QUOTES.some((quote) => text.includes(quote + id + quote))
  const ownIds = findOwnIds(bundle)
  const isLeftover = (file: string) => !usedNames.has(file) && !ownIds.get(file)!.some(isUsed)
  const { left = [], used = [] } = Object.groupBy(contents.keys(), (file) => (isLeftover(file) ? "left" : "used"))
  const modulesOf = (files: readonly string[]) => files.flatMap((file) => [...contents.get(file)!.modules.keys()])
  const usedModules = new Set(modulesOf(used))

  return new Set(modulesOf(left).filter((name) => !usedModules.has(name)))
}
