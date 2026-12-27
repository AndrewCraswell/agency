import { hashBytes } from "../../../hash.ts"
import { findOwnIds, type Bundle } from "./moduleFiles.ts"
import { nameModule } from "./names.ts"
import { createRuleFinder, type StartScript } from "./startScript.ts"

/**
 * Finds what it does to load the file of each ID, because the same files can have other IDs in the next build. Loading a file
 * runs some code or adds modules, and an app can look up which ones are there. What a module does counts by itself, except
 * that two files can have different versions of one. Then it depends on the files, and their order, which one a story gets.
 *
 * Leaves out each ID that can mean more than that, because the start script can have a rule for it.
 */
export function findEffects(bundle: Bundle, starts: readonly StartScript[]): ReadonlyMap<string, string> {
  const { codeById, contents, toRun } = bundle
  const sameEverywhere = new Set([...codeById].flatMap(([id, codes]) => (codes.size === 1 ? [nameModule(id)] : [])))
  const ownIds = findOwnIds(bundle)
  const groups = Map.groupBy(ownIds.keys(), (file) => JSON.stringify(ownIds.get(file)!.toSorted()))
  const hasRule = createRuleFinder(starts)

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
