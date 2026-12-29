import { z } from "zod"
import type { PullRequests } from "../../contracts/pullRequests.ts"
import type { PullRequestLink, RunRecord } from "../../contracts/runRecord.ts"
import { isForkBranch } from "../../forkBranch.ts"
import { checkAnswer, githubApi, type GithubApiOptions } from "./api.ts"
import { drawComment } from "./drawComment.ts"

/** Who writes with the token that GitHub gives to a workflow. */
const AUTHOR = "github-actions[bot]"
const PAGE_SIZE = 100

const pullRequestsSchema = z.array(
  z.object({ number: z.int(), title: z.string(), html_url: z.string(), head: z.object({ sha: z.string() }) })
)

const commentsSchema = z.array(
  z.object({
    id: z.int(),
    body: z.string().nullish(),
    user: z.object({ login: z.string() }).nullable()
  })
)

export interface GithubPullRequestsOptions extends GithubApiOptions {
  /**
   * The project's folder, when the repository has several projects on the dashboard. Each then has a comment and statuses of
   * its own.
   */
  folder?: string | undefined
}

/** Writes on pull requests on GitHub. The token needs to be allowed to write to pull requests and commit statuses. */
export function githubPullRequests({ folder, ...options }: GithubPullRequestsOptions): PullRequests {
  const send = githubApi(options)
  /** Refracto finds its own comment by this line, which GitHub doesn't show. */
  const mark = folder ? `<!-- refracto ${folder} -->` : "<!-- refracto -->"

  async function read<T>(path: string, schema: z.ZodType<T>): Promise<T> {
    const response = await send(path)
    await checkAnswer(response)

    return schema.parse(await response.json())
  }

  async function findComment(pullRequest: number): Promise<number | null> {
    for (let page = 1; ; page += 1) {
      const path = `issues/${pullRequest}/comments?per_page=${PAGE_SIZE}&page=${page}`
      const comments = await read(path, commentsSchema)
      const own = comments.find(({ body, user }) => user?.login === AUTHOR && body?.startsWith(mark))

      if (own || comments.length < PAGE_SIZE) {
        return own?.id ?? null
      }
    }
  }

  /** Someone can push again while a run is captured. The pull request then belongs to the newer run. */
  async function list({ branch, commit }: Pick<RunRecord, "branch" | "commit">): Promise<PullRequestLink[]> {
    const owner = options.repository.split("/")[0]!
    const head = isForkBranch(branch) ? branch : `${owner}:${branch}`
    const pullRequests = await read(`pulls?state=open&head=${encodeURIComponent(head)}`, pullRequestsSchema)

    return pullRequests.flatMap(({ number, title, html_url: url, head: { sha } }) =>
      sha === commit ? [{ number, url, title }] : []
    )
  }

  return {
    find: async (change) => (await list(change))[0] ?? null,
    async showStatus(commit, { name, state, description, url }) {
      const body = JSON.stringify({
        context: folder ? `${name} (${folder})` : name,
        state,
        description,
        target_url: url
      })

      await checkAnswer(await send(`statuses/${commit}`, { method: "POST", body }))
    },
    async comment(change, content, { isOnlyUpdate }) {
      const body = JSON.stringify({ body: `${mark}\n${drawComment(content)}` })

      for (const { number } of await list(change)) {
        const comment = await findComment(number)

        if (comment !== null) {
          await checkAnswer(await send(`issues/comments/${comment}`, { method: "PATCH", body }))
        } else if (!isOnlyUpdate) {
          await checkAnswer(await send(`issues/${number}/comments`, { method: "POST", body }))
        }
      }
    }
  }
}
