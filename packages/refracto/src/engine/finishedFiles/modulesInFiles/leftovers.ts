import { findLoadedIds, isEmptyList, isList } from "./moduleCode.ts"
import { findOwnIds, type Bundle } from "./moduleFiles.ts"
import { nameModule, QUOTES, readFileId, removeEscapes } from "./names.ts"

const NUMBER = /(?<![\w$])\d\w*/g

/**
 * Finds what counts for every story, although nothing leads there, or says why nobody can be certain of the build. `leadsTo`
 * says what else a module or file uses, and `otherTexts` has all the text of the build that isn't in a module.
 *
 * A module stays in the build when the minifier removes the code that used it. Nothing names it anymore then. If something
 * still does, it uses the module in a way that isn't known here. It could use any other module in that way, too, even one that
 * a story also uses in a known way, so nobody can tell what such a build leads to.
 */
export function findForEveryStory(
  { codeById }: Bundle,
  unusedNames: readonly string[],
  leftovers: ReadonlySet<string>,
  otherTexts: readonly string[],
  leadsTo: (name: string) => readonly string[]
): { everyStory: readonly string[] } | { reason: string } {
  const names = new Set(unusedNames)

  // An empty list stays when the code around the `require(name)` goes, because the minifier only does that afterwards.
  const unused = new Map(
    [...codeById].filter(
      ([id, codes]) =>
        names.has(nameModule(id)) &&
        !leftovers.has(nameModule(id)) &&
        ![...codes].every((code) => isEmptyList(id, code))
    )
  )

  // One that is left behind can still name another one that only it has used.
  const texts = [
    ...otherTexts,
    ...[...codeById].flatMap(([id, codes]) => (names.has(nameModule(id)) ? [] : [...codes]))
  ]

  const named = findNamed([...unused.keys()], texts)

  if (named !== undefined) {
    return { reason: `Refracto can’t tell which stories use ${named}` }
  }

  const found = new Set([...unused.keys()].map(nameModule))

  // Nothing is known about who uses one of these, so what it uses counts in the same way. A set also visits what is added to
  // it on the way.
  for (const name of found) {
    for (const used of leadsTo(name)) {
      found.add(used)
    }
  }

  // The same goes for styles. Any other file can be one that was only copied, and a run notices when a story asks for it.
  // That wouldn't be enough for a style sheet, because a new one can appear without a change to any script.
  return { everyStory: [...found, ...unusedNames.filter((name) => name.endsWith(".css") && !found.has(name))] }
}

/**
 * Finds a module whose name is anywhere in a text, also as a part of a longer text, such as `"./a.js,./b.js".split(",")`. Any
 * letter of it can have an escape.
 */
function findNamed(ids: readonly string[], texts: readonly string[]): string | undefined {
  // Most builds have no such module, and removing the escapes from all their code takes time.
  if (ids.length === 0) {
    return undefined
  }

  const readable = texts.flatMap((text) => (text.includes("\\") ? [text, removeEscapes(text)] : [text]))

  return ids.find((id) => readable.some((text) => text.includes(id)))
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
