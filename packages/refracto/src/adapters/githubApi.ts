import { z } from "zod"

export interface GithubApiOptions {
  /** The owner and the name, such as `ada/shop`. */
  repository: string
  readToken: () => Promise<string>
  apiUrl?: string | undefined
}

/**
 * Sends requests about one repository to GitHub. The path starts after the repository's name. Without a path, the request is
 * about the repository itself.
 */
export function githubApi({ repository, readToken, apiUrl = "https://api.github.com" }: GithubApiOptions) {
  return async (
    path = "",
    {
      accept = "application/vnd.github+json",
      ...init
    }: Omit<RequestInit, "headers"> & { accept?: string; headers?: Record<string, string> } = {}
  ): Promise<Response> =>
    fetch(`${apiUrl}/repos/${repository}${path && `/${path}`}`, {
      ...init,
      headers: {
        ...init.headers,
        accept,
        authorization: `Bearer ${await readToken()}`,
        "user-agent": "refracto",
        "x-github-api-version": "2022-11-28"
      }
    })
}

export async function checkAnswer(response: Response): Promise<void> {
  if (!response.ok) {
    throw new Error(await describeAnswer(response))
  }
}

/** Says why GitHub refused. */
export async function describeAnswer(response: Response): Promise<string> {
  const { message } = z
    .object({ message: z.string() })
    .catch({ message: "no details" })
    .parse(await response.json().catch(() => null))

  return `GitHub answered with ${response.status} (${message}).`
}
