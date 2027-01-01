import { z } from "zod"
import type { HistoryState } from "../../retentionPolicy.ts"
import { checkAnswer, githubApi, type GithubApiOptions } from "./api.ts"

export function githubHistory(options: GithubApiOptions) {
  const send = githubApi(options)

  return {
    async pullRequest(number: number): Promise<HistoryState> {
      const response = await send(`pulls/${number}`)
      await checkAnswer(response)

      const details = z
        .object({
          number: z.literal(number),
          state: z.enum(["open", "closed"]),
          merged: z.boolean(),
          closed_at: z.iso.datetime().nullable(),
          merge_commit_sha: z.string().nullable()
        })
        .parse(await response.json())

      if (details.state === "open") {
        return { state: "open" }
      }

      if (!details.closed_at) {
        throw new Error("Missing PR closure time.")
      }

      if (!details.merged) {
        return { state: "closed", closedAt: details.closed_at }
      }

      if (!details.merge_commit_sha) {
        throw new Error("Missing merge commit.")
      }

      return { state: "merged", commit: details.merge_commit_sha, closedAt: details.closed_at }
    },
    async isIdle() {
      for (const workflow of ["refracto.yml", "refracto-publish.yml"]) {
        for (const status of ["in_progress", "queued"]) {
          const response = await send(`actions/workflows/${workflow}/runs?status=${status}&per_page=1`)
          await checkAnswer(response)

          if (z.object({ total_count: z.int() }).parse(await response.json()).total_count !== 0) {
            return false
          }
        }
      }

      return true
    }
  }
}
