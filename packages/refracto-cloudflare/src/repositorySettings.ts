import type { RepositoryList } from "@better-apps/refracto/contracts/repositoryList"

/** Finds the page where someone who runs the repository gives Refracto its permissions. Null when nobody knows it. */
export async function findSettingsUrl(
  repositories: Pick<RepositoryList, "listAccounts">,
  repository: string
): Promise<string | null> {
  const owner = repository.split("/")[0]?.toLowerCase()
  const accounts = await repositories.listAccounts()

  return accounts.find(({ name }) => name.toLowerCase() === owner)?.settingsUrl ?? null
}
