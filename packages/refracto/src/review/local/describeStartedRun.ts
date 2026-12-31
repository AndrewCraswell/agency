import { omit } from "es-toolkit"
import type { StartedRun } from "../../contracts/startedRun.ts"
import { isOnMain } from "../../engine/mainBranch.ts"
import type { RunDetails, RunOverview } from "../model.ts"
import { describePerson } from "./describePerson.ts"
import { describeCommit, titleOf } from "./describeRun.ts"
import { nameSeen } from "./readyDecisions.ts"
import { noStories } from "./storyStates.ts"

/** Longer than any run takes. A machine that broke down can't say that its run has stopped. */
export const LONGEST_RUN_MS = 2 * 60 * 60_000

export function isRecent({ startedAt }: StartedRun): boolean {
  return Date.now() - Date.parse(startedAt) < LONGEST_RUN_MS
}

export function isCapturing(run: StartedRun): boolean {
  return !run.hasStopped && isRecent(run)
}

/** Describes a run that has no results yet, or that ended without any. */
export function describeStartedRun(run: StartedRun): Omit<RunDetails, "storybook"> {
  return {
    id: run.id,
    title: titleOf(run),
    branch: run.branch,
    isOnMain: isOnMain(run),
    pullRequest: run.pullRequest ?? null,
    commit: describeCommit(run),
    author: run.author && describePerson(run.author),
    reviewers: [],
    neededApprovals: 1,
    outcome: isCapturing(run) ? "capturing" : "failed",
    startedAt: run.startedAt,
    tookMs: null,
    note: null,
    browser: null,
    comparedWith: null,
    counts: { changed: 0, approved: 0, rejected: 0, open: 0 },
    storyCount: 0,
    preview: [],
    replacedBy: null,
    changes: [],
    rules: {},
    notCaptured: null,
    progress: null,
    failure: null,
    canChangeReview: false,
    isFirst: false
  }
}

/** The same for a review that reads its stories in parts. */
export const describeStartedOverview = (run: StartedRun): Omit<RunOverview, "storybook"> => ({
  ...omit(describeStartedRun(run), ["changes", "isFirst", "notCaptured", "preview"]),
  groups: noStories(),
  allFailedToLoad: false,
  failedCount: 0,
  failedStoryCount: 0,
  waitingCount: 0,
  readyCount: 0,
  heldByIssuesCount: 0,
  seen: nameSeen(run, { version: "", isOwnView: false, isWaiting: false }),
  notCaptured: null,
  firstComponentCount: null
})
