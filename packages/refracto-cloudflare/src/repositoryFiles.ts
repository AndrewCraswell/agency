import type { BranchFiles } from "@better-apps/refracto/contracts/branchFiles"
import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import type { Reviewer } from "./signIn.ts"

/**
 * Opens a repository with the reviewer's own account, once something really needs a file. Looking at a run doesn't, because it
 * names its approved pictures itself.
 */
export function openRepositoryFiles(
  { accounts }: Reviewer,
  host: Pick<RepositoryHost, "address" | "files" | "name">,
  repository: string
): BranchFiles {
  async function open(): Promise<BranchFiles> {
    const token = await accounts.get(host.address)?.findToken()

    if (!token) {
      throw new Error(`Connect your ${host.name} account to review changes.`)
    }

    return host.files(token, repository)
  }

  return {
    list: async (commit, folder) => (await open()).list(commit, folder),
    read: async (commit, paths) => (await open()).read(commit, paths),
    findNewestCommit: async (branch) => (await open()).findNewestCommit(branch),
    commit: async (change) => (await open()).commit(change)
  }
}
