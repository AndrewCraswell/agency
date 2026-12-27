import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs"

const params = {
  account: parseAsString,
  repository: parseAsString,
  /** Only counts in a narrow window, which shows one step at a time. */
  step: parseAsStringLiteral(["repository", "storybook"]).withDefault("repository")
}

/** What someone chose so far. It lives in the address, so it is still there when they come back from GitHub. */
export function useNewProjectChoice() {
  const [{ account, repository, step }, setParams] = useQueryStates(params)

  return {
    accountId: account,
    repositoryPath: repository,
    step,
    chooseAccount: (id: string) => setParams({ account: id, repository: null }),
    chooseRepository: (path: string) => setParams({ repository: path }),
    goTo: (next: "repository" | "storybook") => setParams({ step: next })
  }
}
