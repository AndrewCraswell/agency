import type { RepositoryList } from "@better-apps/refracto/contracts/repositoryList"

/** Stands in for the repositories of a service. All of them have these files. */
export function repositoriesWith(
  files: Readonly<Record<string, string>> = {},
  changes: Partial<RepositoryList> = {}
): RepositoryList {
  return {
    listAccounts: async () => [],
    listRepositories: async () => [],
    openFiles: () => ({
      list: async () => Object.keys(files),
      read: async (paths) => paths.map((path) => files[path] ?? null)
    }),
    findPlace: async (repository) => ({
      id: repository.split("/")[1] ?? "",
      path: repository,
      url: `https://forge.example/${repository}`,
      mainBranch: "trunk",
      canPush: true,
      canAdminister: false
    }),
    listRequiredChecks: async () => [],
    countPushes: async () => 40,
    ...changes
  }
}
