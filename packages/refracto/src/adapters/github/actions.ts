import { appendFile, readFile } from "node:fs/promises"
import { z } from "zod"
import type { CiProvider } from "../../contracts/ciProvider.ts"
import type { Reporter, RunSummary } from "../../contracts/reporter.ts"
import type { StoryResult, VisualResult } from "../../contracts/runRecord.ts"
import type { SlicedRun } from "../../contracts/slicedRun.ts"
import { gatherAll, type Gatherer } from "../../slicedRun.ts"
import { commonCommit, describeUnchangedSince } from "../../unchangedResults.ts"
import { requestGithubProof } from "./proof.ts"
import { readGithubRun } from "./run.ts"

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
        const { branch, commit } = readGithubRun(event)

        return { branch, commit }
      }

      return { branch: environment.GITHUB_REF_NAME || "unknown", commit: environment.GITHUB_SHA || "unknown" }
    },
    requestProof: requestGithubProof,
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

      await appendFile(file, await describeRun(run, summary))

      return file
    }
  }
}

/** The result as Markdown. */
export async function describeRun(run: SlicedRun, summary: RunSummary): Promise<string> {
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

  const isVisual =
    (status: VisualResult["status"]) =>
    ({ isFlaky, outcome }: StoryResult) =>
      outcome.status === "captured" && outcome.visual.status === status && !isFlaky

  const lists = [
    listResults("Changed", isVisual("changed")),
    listResults("New", isVisual("new")),
    listResults("Removed", ({ outcome }) => outcome.status === "removed"),
    listResults("Failed", ({ isFlaky, outcome }) => outcome.status === "failed" && !outcome.isKnown && !isFlaky)
  ]

  let unchangedSince: string | undefined

  await gatherAll(run, [
    ...lists,
    {
      add({ results }) {
        for (const result of results) {
          if (result.unchangedSince !== undefined) {
            unchangedSince = commonCommit(unchangedSince, result.unchangedSince)
          }
        }
      }
    }
  ])

  return [
    summary.passed ? "## Refracto: nothing to review" : "## Refracto: this change can't merge yet",
    "",
    `| ${shown.map(([label]) => label).join(" | ")} |`,
    `|${shown.map(() => " ---: |").join("")}`,
    `| ${shown.map(([, count]) => count).join(" | ")} |`,
    "",
    ...(unchangedSince === undefined ? [] : [describeUnchangedSince(unchangedSince, summary.notCaptured), ""]),
    ...lists.flatMap(({ finish }) => finish()),
    ""
  ].join("\n")
}

/** Lists the first results of a kind under a heading, and counts the others. */
function listResults(heading: string, matches: (result: StoryResult) => boolean): Gatherer<readonly string[]> {
  const labels: string[] = []
  let more = 0

  return {
    add({ results }) {
      const found = results.filter(matches)
      const shown = found.slice(0, LIST_LIMIT - labels.length)
      labels.push(...shown.map(describeStory))
      more += found.length - shown.length
    },
    finish: () =>
      labels.length === 0 ? [] : [`### ${heading}`, "", ...labels, ...(more > 0 ? [`- And ${more} more`] : []), ""]
  }
}

function describeStory({ title, name, mode }: StoryResult): string {
  // Story names can hold any text, and this keeps it from turning into formatting or a mention.
  const label = `${name ? `${title} / ${name}` : title} (${mode})`.replaceAll("`", "'").replaceAll(/\s+/g, " ")

  return `- \`${label}\``
}
