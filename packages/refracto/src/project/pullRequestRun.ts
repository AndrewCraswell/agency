import { z } from "zod"
import { CommandError } from "../commandError.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { nameForkBranch } from "../forkBranch.ts"
import { runCommand } from "./processes.ts"

const pullRequestSchema = z.object({
  url: z.url(),
  headRefName: z.string(),
  headRefOid: z.string(),
  isCrossRepository: z.boolean(),
  /** Null when the fork is gone. */
  headRepositoryOwner: z.object({ login: z.string() }).nullable()
})

const workflowRunsSchema = z.object({
  workflow_runs: z.array(z.object({ id: z.int(), status: z.string().nullable(), run_started_at: z.iso.datetime() }))
})

const artifactsSchema = z.object({
  artifacts: z.array(z.object({ expired: z.boolean(), created_at: z.iso.datetime() }))
})

/** Runs the GitHub CLI. */
export type AskGithub = (args: readonly string[]) => Promise<{ code: number | null; output: string }>

/** The workflow run that has the pictures of a pull request's newest commit. */
export interface PullRequestRun extends Pick<RunRecord, "branch" | "commit"> {
  repository: string
  workflowRun: number
  /** False while some machines may still be taking pictures. */
  isFinished: boolean
}

const askGithubCli: AskGithub = (args) => runCommand("gh", args, process.cwd())

/** Finds the run that saved something with this name for the newest commit. An older commit would show older pictures. */
export async function findPullRequestRun(
  pullRequest: number,
  artifact: string,
  ask: AskGithub = askGithubCli
): Promise<PullRequestRun> {
  const fields = Object.keys(pullRequestSchema.shape).join(",")
  const details = await read(["pr", "view", String(pullRequest), "--json", fields], pullRequestSchema, ask)
  const { headRefName, headRefOid: commit, headRepositoryOwner: owner } = details
  const { host, pathname } = new URL(details.url)
  const repository = pathname.split("/").slice(1, 3).join("/")

  const readActions = <T>(path: string, schema: z.ZodType<T>) =>
    read(["api", "--hostname", host, `repos/${repository}/actions/${path}`], schema, ask)

  const { workflow_runs: found } = await readActions(`runs?head_sha=${commit}&per_page=100`, workflowRunsSchema)
  const newestFirst = found.toSorted((a, b) => Date.parse(b.run_started_at) - Date.parse(a.run_started_at))

  const runs = await Promise.all(
    newestFirst.map(async ({ id, status, run_started_at: startedAt }) => {
      const { artifacts } = await readActions(`runs/${id}/artifacts?name=${artifact}`, artifactsSchema)
      const isFinished = status === "completed"

      // Someone can start a run again. Until that is over, what the earlier attempt saved is about to be replaced.
      const current = artifacts.filter(
        ({ created_at: createdAt }) => isFinished || Date.parse(createdAt) >= Date.parse(startedAt)
      )

      return {
        id,
        isFinished,
        hasPictures: current.some(({ expired }) => !expired),
        hasExpired: current.some(({ expired }) => expired)
      }
    })
  )

  const run = runs.find(({ hasPictures }) => hasPictures)

  if (!run) {
    throw describeMissingRun(pullRequest, commit, runs)
  }

  return {
    // A fork's own `main` isn't the project's main branch.
    branch: details.isCrossRepository ? nameForkBranch(owner?.login || "unknown", headRefName) : headRefName,
    commit,
    repository: `${host}/${repository}`,
    workflowRun: run.id,
    isFinished: run.isFinished
  }
}

export function describeUnfinishedRun(pullRequest: number): CommandError {
  return new CommandError(
    `GitHub is still working on pull request ${pullRequest}, and doesn't have its pictures yet. Try again when its checks have finished.`,
    { code: "runNotFinished", next: `refracto status --run ${pullRequest}` }
  )
}

function describeMissingRun(
  pullRequest: number,
  commit: string,
  runs: readonly { isFinished: boolean; hasExpired: boolean }[]
): Error {
  if (runs.some(({ isFinished }) => !isFinished)) {
    return describeUnfinishedRun(pullRequest)
  }

  const subject = `the newest commit of pull request ${pullRequest} (${commit.slice(0, 7)})`

  return new Error(
    runs.some(({ hasExpired }) => hasExpired)
      ? `GitHub has deleted the pictures of ${subject}, because it keeps them for only a few days. Start its Refracto check again to get new ones.`
      : `GitHub has no pictures of this project for ${subject}. Either nothing in the project changed, or its Refracto check hasn't taken any.`
  )
}

async function read<T>(args: readonly string[], schema: z.ZodType<T>, ask: AskGithub): Promise<T> {
  const { code, output } = await ask(args)

  if (code !== 0) {
    throw new Error(
      `The GitHub CLI couldn't read this pull request.\n${output.trim()}\nCheck that \`gh\` is installed, and signed in with \`gh auth login\`.`
    )
  }

  return schema.parse(JSON.parse(output))
}
