import { appendFile, readFile } from "node:fs/promises"
import { z } from "zod"
import type { CiProvider } from "../contracts/ciProvider.ts"
import type { Reporter, RunSummary } from "../contracts/reporter.ts"
import type { RunRecord, StoryResult, VisualResult } from "../contracts/runRecord.ts"
import { describeUnchangedResults } from "../unchangedResults.ts"
import { commentOnPullRequest } from "./githubComment.ts"

const LIST_LIMIT = 50

const repository = z.object({ full_name: z.string() })

const pullRequestEvent = z.object({
  pull_request: z.object({
    head: z.object({
      ref: z.string(),
      sha: z.string(),
      /** The owner and the branch, such as `ada:main`. */
      label: z.string(),
      /** Null when the fork is gone. */
      repo: repository.nullable()
    }),
    base: z.object({ repo: repository })
  })
})

/** What a workflow gets that starts after another one. It knows more than the code that the other one ran. */
const workflowRunEvent = z.object({
  repository,
  workflow_run: z.object({
    head_branch: z.string(),
    head_sha: z.string(),
    head_repository: repository.extend({ owner: z.object({ login: z.string() }) }).nullable()
  })
})

/** Reads what GitHub Actions says about the change, and writes the result on the page of the workflow run. */
export function githubActions(): CiProvider {
  return {
    name: "GitHub Actions",
    detect: (environment) => environment.GITHUB_ACTIONS === "true",
    async readChange(environment) {
      const event: unknown = environment.GITHUB_EVENT_PATH
        ? JSON.parse(await readFile(environment.GITHUB_EVENT_PATH, "utf8"))
        : null
      const pullRequest = pullRequestEvent.safeParse(event)

      // A fork's own `main` isn't the project's main branch, so a fork's branches keep the owner's name.
      if (pullRequest.success) {
        const { head, base } = pullRequest.data.pull_request
        const isFork = head.repo?.full_name !== base.repo.full_name

        return { branch: isFork ? head.label : head.ref, commit: head.sha }
      }

      // This fails if the event can't be read. The environment names the main branch here, which a fork must not pass for.
      if (environment.GITHUB_EVENT_NAME === "workflow_run") {
        const { repository: own, workflow_run: run } = workflowRunEvent.parse(event)
        const { head_branch: branch, head_sha: commit, head_repository: origin } = run
        const isFork = origin?.full_name !== own.full_name

        return { branch: isFork ? `${origin?.owner.login ?? "unknown"}:${branch}` : branch, commit }
      }

      return { branch: environment.GITHUB_REF_NAME || "unknown", commit: environment.GITHUB_SHA || "unknown" }
    },
    reporter: jobSummary()
  }
}

function jobSummary(): Reporter {
  return {
    name: "GitHub Actions summary",
    async write(run, summary) {
      const file = process.env.GITHUB_STEP_SUMMARY

      if (!file) {
        throw new Error("GitHub Actions didn't say where to write the summary.")
      }

      await appendFile(file, describeRun(run, summary))

      // The next steps of the job can then link to the run.
      if (process.env.GITHUB_OUTPUT) {
        await appendFile(process.env.GITHUB_OUTPUT, `run-id=${run.id}\n`)
      }

      const { GITHUB_API_URL: apiUrl, GITHUB_REPOSITORY: repository, GITHUB_TOKEN: token } = process.env
      const { REFRACTO_ADDRESS: dashboardUrl } = process.env

      // Only the workflow that saves runs for the dashboard has these two.
      if (dashboardUrl && token && repository) {
        await commentOnPullRequest(run, summary, { repository, token, dashboardUrl, apiUrl })
      }

      return file
    }
  }
}

/** The result as Markdown. */
export function describeRun(run: RunRecord, summary: RunSummary): string {
  const counts = [
    ["Unchanged", summary.unchanged],
    ["Changed", summary.changed],
    ["New", summary.new],
    ["Removed", summary.removed],
    ["Failed", summary.failed],
    ["Flaky", summary.flaky],
    ["Already failing on main", summary.knownFailures],
    ["Accessibility", summary.accessibilityFailures]
  ] as const
  const shown = counts.filter(([label, count]) => count > 0 || label === "Unchanged")
  const list = (heading: string, matches: (result: StoryResult) => boolean) => {
    const labels = run.results.filter(matches).map(describeStory)
    const more = labels.length - LIST_LIMIT

    return labels.length === 0
      ? []
      : [`### ${heading}`, "", ...labels.slice(0, LIST_LIMIT), ...(more > 0 ? [`- And ${more} more`] : []), ""]
  }
  const unchangedResults = describeUnchangedResults(run)
  const isVisual =
    (status: VisualResult["status"]) =>
    ({ isFlaky, outcome }: StoryResult) =>
      outcome.status === "captured" && outcome.visual.status === status && !isFlaky

  return [
    summary.passed ? "## Refracto: nothing to review" : "## Refracto: this change can't merge yet",
    "",
    `| ${shown.map(([label]) => label).join(" | ")} |`,
    `|${shown.map(() => " ---: |").join("")}`,
    `| ${shown.map(([, count]) => count).join(" | ")} |`,
    "",
    ...(unchangedResults ? [unchangedResults, ""] : []),
    ...list("Changed", isVisual("changed")),
    ...list("New", isVisual("new")),
    ...list("Removed", ({ outcome }) => outcome.status === "removed"),
    ...list("Failed", ({ isFlaky, outcome }) => outcome.status === "failed" && !outcome.isKnown && !isFlaky),
    ""
  ].join("\n")
}

function describeStory({ title, name, mode }: StoryResult): string {
  // Story names can hold any text, and this keeps it from turning into formatting or a mention.
  const label = `${name ? `${title} / ${name}` : title} (${mode})`.replaceAll("`", "'").replaceAll(/\s+/g, " ")

  return `- \`${label}\``
}
