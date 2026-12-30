import type { BranchPullRequest } from "@better-apps/refracto/contracts/branchPullRequest"
import type { RunStore } from "@better-apps/refracto/contracts/recordStore"
import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { isOnMain } from "@better-apps/refracto/engine/mainBranch"
import { changeSlices } from "@better-apps/refracto/slicedRun"
import { attempted } from "./attempted.ts"
import { createMemory } from "./memory.ts"
import type { Reviewer } from "./signIn.ts"
import { timed } from "./timings.ts"

/** Long enough for someone who clicks around, and short enough for someone who has just merged. */
const REMEMBER_MS = 60_000

export interface ClosedRunsOptions {
  runs: Pick<RunStore, "updateRun">
  host: Pick<RepositoryHost, "address" | "findPullRequests" | "name">
  repository: string
  /** Called once after any number of runs changed. */
  onChange: () => Promise<void>
}

/** What has to be known about a run to say whether it still waits, and what it is about. */
export interface OpenRun extends Pick<RunRecord, "branch" | "id" | "startedAt"> {
  commit: string | null
  isClosed: boolean
  /** The number of its pull request, or null when the run doesn't know it. */
  pullRequest: number | null
  /** What people see. */
  title: string
}

/**
 * Runs wait for a review only while their pull request is open. The server has no account of its own to follow pull requests
 * with, so it looks with the account of whoever opens the runs, and saves the answer for everyone else. Someone can also give
 * the pull request another title, which its runs then have, too.
 */
export function closedRuns({ runs, host, repository, onChange }: ClosedRunsOptions) {
  const known = createMemory<BranchPullRequest | null>({ lifeMs: REMEMBER_MS })

  async function learn({ accounts }: Reviewer, branches: readonly string[]) {
    const token = await accounts.get(host.address)?.findToken()

    if (!token || branches.length === 0) {
      return
    }

    // Without an answer, the runs stay as they are, and nobody waits for the next try right away.
    branches.forEach((branch) => known.keep(branch, null))
    const found = await timed("pullRequests", () => host.findPullRequests(token, repository, branches))
    branches.forEach((branch) => known.keep(branch, found.get(branch) ?? null))
  }

  async function correct(reviewer: Reviewer, candidates: readonly OpenRun[]): Promise<boolean> {
    const open = candidates.filter((run) => !isOnMain(run))
    const branches = new Set(open.map(({ branch }) => branch))
    await learn(
      reviewer,
      [...branches].filter((branch) => known.read(branch) === undefined)
    )

    const outdated = open.flatMap((run) => {
      const pullRequest = known.read(run.branch)

      if (!pullRequest) {
        return []
      }

      const isClosed = endedWith(run, pullRequest)
      const hasNewTitle = run.pullRequest === pullRequest.number && run.title !== pullRequest.title

      return isClosed !== run.isClosed || hasNewTitle ? [{ id: run.id, isClosed, pullRequest }] : []
    })

    await Promise.all(
      outdated.map(({ id, isClosed, pullRequest: { number, title } }) =>
        runs.updateRun(id, async (saved) =>
          changeSlices(saved, (run) => ({
            ...run,
            isClosed,
            ...(run.pullRequest?.number === number && { pullRequest: { ...run.pullRequest, title } })
          }))
        )
      )
    )

    if (outdated.length > 0) {
      await onChange()
    }

    return outdated.length > 0
  }

  return {
    /** Saves which of these runs are closed or open again, and their new titles. Returns whether any changed. Never rejects. */
    async correct(reviewer: Reviewer, candidates: readonly OpenRun[]): Promise<boolean> {
      const result = await attempted(correct(reviewer, candidates))

      if (result instanceof Error) {
        console.error(`${host.name} didn’t say how the pull requests are doing.`, result)

        return false
      }

      return result
    }
  }
}

/** A branch can go on after its pull request ended. A run of what came then has nothing to do with that one. */
function endedWith({ commit, startedAt }: OpenRun, { isOpen, closedAt, commit: last }: BranchPullRequest): boolean {
  return !isOpen && (commit === last || (closedAt !== null && Date.parse(startedAt) < Date.parse(closedAt)))
}
