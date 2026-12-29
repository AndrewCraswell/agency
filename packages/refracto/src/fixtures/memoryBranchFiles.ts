import type { BranchFiles } from "../contracts/branchFiles.ts"

/** Stands in for a repository on a host. `commits` has each commit's branch and message. */
export function memoryBranchFiles() {
  const branches = new Map<string, Map<string, string>>()
  /** The content of every version, because git keeps the old ones too. */
  const contents = new Map<string, string>()
  const commits: string[] = []
  const newest = new Map<string, string>()

  const files: BranchFiles = {
    async list(branch, folder) {
      return [...(branches.get(branch) ?? [])].flatMap(([path, version]) =>
        path.slice(0, path.lastIndexOf("/")) === folder ? [{ path, version }] : []
      )
    },
    findNewestCommit: async (branch) => newest.get(branch) ?? null,
    read: async ({ version }) => contents.get(version)!,
    async commit({ branch, path, text, message, replaces }) {
      const versions = branches.get(branch) ?? new Map<string, string>()

      if ((versions.get(path) ?? null) !== replaces) {
        return { isSaved: false, reason: "The file has changed." }
      }

      const version = String(contents.size + 1)
      contents.set(version, text)
      branches.set(branch, versions.set(path, version))
      commits.push(`${branch}: ${message}`)

      const commit = `commit-${commits.length}`
      newest.set(branch, commit)

      return { isSaved: true, commit }
    }
  }

  return { commits, files }
}
