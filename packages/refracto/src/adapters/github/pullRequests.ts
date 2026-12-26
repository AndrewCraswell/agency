import { z } from "zod"
import type { PullRequests } from "../../contracts/pullRequests.ts"
import { isForkBranch } from "../../forkBranch.ts"
import { checkAnswer, githubApi, type GithubApiOptions } from "./api.ts"
import { drawComment } from "./drawComment.ts"

/** Refracto finds its own comment by this line, which GitHub doesn't show. */
const MARK = "<!-- refracto -->"

/** Who writes with the token that GitHub gives to a workflow. */
const AUTHOR = "github-actions[bot]"
const PAGE_SIZE = 100

const pullRequestsSchema = z.array(z.object({ number: z.int(), head: z.object({ sha: z.string() }) }))

const commentsSchema = z.array(
  z.object({
    id: z.int(),
    body: z.string().nullish(),
    user: z.object({ login: z.string() }).nullable()
  })
)

/** Writes on pull requests on GitHub. The token needs to be allowed to write to pull requests and commit statuses. */
export function githubPullRequests(options: GithubApiOptions): PullRequests {
  const send = githubApi(options)

  async function read<T>(path: string, schema: z.ZodType<T>): Promise<T> {
    const response = await send(path)
    await checkAnswer(response)

    return schema.parse(await response.json())
  }

  async function findComment(pullRequest: number): Promise<number | null> {
    for (let page = 1; ; page += 1) {
      const path = `issues/${pullRequest}/comments?per_page=${PAGE_SIZE}&page=${page}`
      const comments = await read(path, commentsSchema)
      const own = comments.find(({ body, user }) => user?.login === AUTHOR && body?.startsWith(MARK))

      if (own || comments.length < PAGE_SIZE) {
        return own?.id ?? null
      }
    }
  }

  return {
    async showStatus(commit, { name, state, description, url }) {
      const body = JSON.stringify({ context: name, state, description, target_url: url })
      await checkAnswer(await send(`statuses/${commit}`, { method: "POST", body }))
    },
    async comment({ branch, commit }, content, { isOnlyUpdate }) {
      const owner = options.repository.split("/")[0]!
      const head = isForkBranch(branch) ? branch : `${owner}:${branch}`
      const pullRequests = await read(`pulls?state=open&head=${encodeURIComponent(head)}`, pullRequestsSchema)
      const body = JSON.stringify({ body: `${MARK}\n${drawComment(content)}` })

      // Someone can push again while a run is captured. The newer run then writes the comment.
      for (const { number } of pullRequests.filter(({ head: { sha } }) => sha === commit)) {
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
