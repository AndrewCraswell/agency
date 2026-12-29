import { setTimeout } from "node:timers/promises"
import { z } from "zod"
import { readCommitTitle } from "../../commitTitle.ts"
import type { RunRecord } from "../../contracts/runRecord.ts"
import { nameForkBranch } from "../../forkBranch.ts"
import { checkAnswer, githubApi, type GithubApiOptions } from "./api.ts"

/** GitHub doesn't count an answer that nothing changed, so asking this often doesn't use up the limit of requests. */
const POLL_MS = 5000

/** How often in a row GitHub may not answer. That is a minute. */
const MOST_MISSES = 12
const NOT_MODIFIED = 304

const repository = z.object({ full_name: z.string() })

const workflowRunEvent = z.object({
  repository,
  workflow_run: z.object({
    id: z.int(),
    run_attempt: z.int(),
    run_started_at: z.iso.datetime(),
    html_url: z.string(),
    head_branch: z.string(),
    head_sha: z.string(),
    /** Null when the fork is gone. */
    head_repository: repository.extend({ owner: z.object({ login: z.string() }) }).nullable(),
    head_commit: z
      .object({ message: z.string(), author: z.object({ name: z.string(), email: z.string() }).nullable() })
      .nullable()
  })
})

const stateSchema = z.object({ status: z.string().nullable(), conclusion: z.string().nullable(), run_attempt: z.int() })
const artifactsSchema = z.object({ artifacts: z.array(z.object({ created_at: z.string() })) })

/** The run of another workflow, which GitHub started this one for. */
export interface GithubRun extends Pick<RunRecord, "id" | "branch" | "commit" | "title" | "author" | "startedAt"> {
  /** GitHub's own number for it. */
  workflowRun: number
  attempt: number
  /** The page with its log. */
  url: string
}

/**
 * Reads which run GitHub started this workflow for. It comes from GitHub alone, because the code that the other workflow ran
 * could say anything. So the ID can't be one of a run that is already saved, and it is known before there are results.
 */
export function readGithubRun<Input>(event: Input): GithubRun {
  const { repository: own, workflow_run: run } = workflowRunEvent.parse(event)
  const { head_branch: branch, head_repository: origin, head_commit: commit } = run
  // A fork's own `main` isn't the project's main branch, so a fork's branches keep the owner's name.
  const isFork = origin?.full_name !== own.full_name

  return {
    // Names of runs start with the time, so that they sort from the oldest to the newest.
    id: run.run_started_at.replaceAll(":", "-").replace(/(\.\d+)?Z$/, `-${run.id}-${run.run_attempt}Z`),
    branch: isFork ? nameForkBranch(origin?.owner.login ?? "unknown", branch) : branch,
    commit: run.head_sha,
    title: commit && readCommitTitle(commit.message),
    author: commit?.author ?? null,
    startedAt: run.run_started_at,
    workflowRun: run.id,
    attempt: run.run_attempt,
    url: run.html_url
  }
}

/** Finds GitHub's own number in the ID of a run. Returns null for a run from somewhere else, such as someone's computer. */
export function findWorkflowRun(runId: string): number | null {
  const [, workflowRun] = /^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d-(\d+)-\d+Z$/.exec(runId) ?? []

  return workflowRun === undefined ? null : Number(workflowRun)
}

export interface GithubRunWatcher {
  /** Waits until the run has saved this artifact. Returns false when it ended without it. */
  waitForArtifact(name: string): Promise<boolean>
  /** Waits until the run has ended. Returns whether every job passed. */
  waitForEnd(): Promise<boolean>
}

/** Follows a run of another workflow while it is busy. */
export function watchGithubRun(
  { workflowRun, attempt, startedAt }: GithubRun,
  options: GithubApiOptions & { pollMs?: number }
): GithubRunWatcher {
  const { pollMs = POLL_MS } = options
  const readState = createReader(`actions/runs/${workflowRun}`, stateSchema, options)

  /** Someone can start the run again. This attempt is over then, too. */
  async function findEnd() {
    const state = await readState()

    return state && (state.status === "completed" || state.run_attempt > attempt) ? state : null
  }

  return {
    async waitForArtifact(name) {
      const path = `actions/runs/${workflowRun}/artifacts?name=${encodeURIComponent(name)}`
      const readArtifacts = createReader(path, artifactsSchema, options)

      for (;;) {
        // In this order, because the artifact can arrive right before the end.
        const isOver = (await findEnd()) !== null
        const { artifacts = [] } = (await readArtifacts()) ?? {}
        // An earlier attempt leaves its artifacts. They only count if this one doesn't make its own.
        const isNew = artifacts.some(({ created_at: createdAt }) => Date.parse(createdAt) >= Date.parse(startedAt))

        if (isNew || isOver) {
          return artifacts.length > 0
        }

        await setTimeout(pollMs)
      }
    },
    async waitForEnd() {
      for (;;) {
        const end = await findEnd()

        if (end) {
          return end.conclusion === "success"
        }

        await setTimeout(pollMs)
      }
    }
  }
}

/** Reads the same address again and again. While GitHub doesn't answer, it returns what it read last. */
function createReader<T>(path: string, schema: z.ZodType<T>, options: GithubApiOptions): () => Promise<T | null> {
  const send = githubApi(options)
  let latest: { value: T; etag: string } | null = null
  let misses = 0

  return async () => {
    try {
      const response = await send(path, { headers: latest ? { "if-none-match": latest.etag } : {} })

      if (response.status !== NOT_MODIFIED) {
        await checkAnswer(response)
        latest = { value: schema.parse(await response.json()), etag: response.headers.get("etag") ?? "" }
      }

      misses = 0
    } catch (error) {
      misses += 1

      if (misses === MOST_MISSES) {
        throw error
      }
    }

    return latest?.value ?? null
  }
}
