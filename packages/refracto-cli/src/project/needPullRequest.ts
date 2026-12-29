import { CommandError, type ErrorDetails } from "@better-apps/refracto/commandError"
import { z } from "zod"

const linkSchema = z.object({ number: z.number(), url: z.string() })

/** The dashboard needs a permission that only an admin of the repository can give. */
export const notAllowedSchema = z.object({ kind: z.literal("notAllowed"), settingsUrl: z.string().nullable() })

/** What the dashboard answers when it was asked to open a pull request. */
export const pullRequestSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("opened"), pullRequest: linkSchema }),
  notAllowedSchema,
  z.object({ kind: z.literal("branchRefused") })
])

export type PullRequestLink = z.infer<typeof linkSchema>

/** Returns the pull request, or says who stands in the way. `help` is a way to do without one. */
export function needPullRequest(
  result: z.infer<typeof pullRequestSchema>,
  help: Pick<ErrorDetails, "next" | "nextReason"> = {}
): PullRequestLink {
  switch (result.kind) {
    case "opened":
      return result.pullRequest
    case "notAllowed":
      throw askAdmin(result)
    case "branchRefused":
      throw new CommandError("The rules of the repository don't let Refracto add a branch.", {
        code: "notAllowed",
        ...help
      })
  }
}

export function askAdmin({ settingsUrl }: z.infer<typeof notAllowedSchema>): CommandError {
  const place = settingsUrl === null ? "." : `: ${settingsUrl}`

  return new CommandError(`An admin of the repository has to allow this first${place}`, { code: "notAllowed" })
}
