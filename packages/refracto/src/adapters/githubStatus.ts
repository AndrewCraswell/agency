import { checkAnswer, githubApi, type GithubApiOptions } from "./githubApi.ts"

/** One line in the list of checks on a commit's pull request. */
export interface GithubStatus {
  name: string
  state: "error" | "pending" | "success"
  description: string
  /** Where "Details" leads. */
  url: string
}

/** Shows a status on a commit. It takes the place of an earlier one with the same name. */
export async function showStatus(
  commit: string,
  { name, state, description, url }: GithubStatus,
  options: GithubApiOptions
): Promise<void> {
  const body = JSON.stringify({ context: name, state, description, target_url: url })
  await checkAnswer(await githubApi(options)(`statuses/${commit}`, { method: "POST", body }))
}
