import { collect } from "../collect.ts"
import type { BranchFiles } from "../contracts/branchFiles.ts"

/**
 * Stands in for a repository on a host. Each branch starts with a commit that has no files. `commits` has the branch and
 * message of every later one, and `changes` has what it changed.
 */
export function memoryBranchFiles(...branches: readonly string[]) {
  /** The files of every commit, because git keeps the old ones too. */
  const contents = new Map<string, ReadonlyMap<string, string>>([["start", new Map()]])
  const newest = new Map(branches.map((branch) => [branch, "start"]))
  const commits: string[] = []
  const changes: ReadonlyMap<string, string | null>[] = []

  const files: BranchFiles = {
    findNewestCommit: async (branch) => newest.get(branch) ?? null,
    list: async (commit, folder) => listNames([...contents.get(commit)!.keys()], folder),
    read: async (commit, paths) => paths.map((path) => contents.get(commit)!.get(path) ?? null),
    async commit({ branch, parent, files: changedFiles, describe }) {
      const changed = new Map(await collect(changedFiles))

      if (newest.get(branch) !== parent) {
        return { isSaved: false, reason: "The branch has changed." }
      }

      const before = contents.get(parent)!
      const missing = Array.from(changed).find(([path, text]) => text === null && !before.has(path))

      if (missing) {
        throw new Error(`There is no ${missing[0]} to delete.`)
      }

      const commit = `commit-${commits.push(`${branch}: ${describe()}`)}`
      changes.push(changed)
      contents.set(commit, applyFiles(before, changed))
      newest.set(branch, commit)

      return { isSaved: true, commit }
    }
  }

  return { changes, commits, files }
}

/** Lists what a folder holds, one level deep. */
export function listNames(paths: readonly string[], folder: string): string[] {
  const start = `${folder}/`

  return [...new Set(paths.flatMap((path) => (path.startsWith(start) ? path.slice(start.length).split("/", 1) : [])))]
}

export function applyFiles(
  before: ReadonlyMap<string, string>,
  changed: ReadonlyMap<string, string | null>
): Map<string, string> {
  return new Map(
    [...before, ...changed].flatMap(([path, text]) =>
      text === null || changed.get(path) === null ? [] : [[path, text] as const]
    )
  )
}
