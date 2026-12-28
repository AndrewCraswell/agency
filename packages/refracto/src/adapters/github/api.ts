import { z } from "zod"
import { ExpiredConnectionError } from "../../contracts/expiredConnection.ts"

const NOT_SIGNED_IN = 401

/** How GitHub says that its app lacks a permission. It has words of its own for workflow files. */
const APP_LACKS_PERMISSION = /not accessible by integration|without `?workflows?`? permission/i

export interface GithubAccess {
  readToken: () => Promise<string>
  apiUrl?: string | undefined
}

export interface GithubApiOptions extends GithubAccess {
  /** The owner and the name, such as `ada/shop`. */
  repository: string
}

type GithubRequest = Omit<RequestInit, "headers"> & { accept?: string; headers?: Record<string, string> }

/** Sends requests to GitHub. The path starts with a slash, such as `/user/installations`. */
export function githubRequest({ readToken, apiUrl = "https://api.github.com" }: GithubAccess) {
  return async (path: string, { accept = "application/vnd.github+json", ...init }: GithubRequest = {}) =>
    fetch(`${apiUrl}${path}`, {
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

/**
 * Sends requests about one repository to GitHub. The path starts after the repository's name. Without a path, the request is
 * about the repository itself.
 */
export function githubApi({ repository, ...access }: GithubApiOptions) {
  const send = githubRequest(access)

  return (path = "", request?: GithubRequest): Promise<Response> =>
    send(`/repos/${repository}${path && `/${path}`}`, request)
}

export async function checkAnswer(response: Response): Promise<void> {
  if (!response.ok) {
    const message = await describeAnswer(response)

    throw response.status === NOT_SIGNED_IN ? new ExpiredConnectionError(message) : new Error(message)
  }
}

/** Whether someone who runs the repository has to allow this first. */
export const lacksPermission = (message: string): boolean => APP_LACKS_PERMISSION.test(message)

/** Says why GitHub refused. */
export async function describeAnswer(response: Response): Promise<string> {
  const { message } = z
    .object({ message: z.string() })
    .catch({ message: "no details" })
    .parse(await response.json().catch(() => null))

  return `GitHub answered with ${response.status} (${message}).`
}
