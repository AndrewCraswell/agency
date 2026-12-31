import { omit } from "es-toolkit"
import type { CaptureEnvironment } from "../../contracts/baselines.ts"
import { browserLabels } from "../../contracts/browserModes.ts"
import type { RunSums } from "../../contracts/runLines.ts"
import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { SlicedRun } from "../../contracts/slicedRun.ts"
import { canTakeBack } from "../../engine/answers.ts"
import { explainChange } from "../../engine/environmentChange.ts"
import { isOnMain } from "../../engine/mainBranch.ts"
import { describeUnreachableHosts } from "../../engine/unreachableHosts.ts"
import { gatherAll, headOf } from "../../slicedRun.ts"
import { shortenCommit } from "../../unchangedResults.ts"
import type { RunBrief, RunView } from "../briefStore.ts"
import type { Change, Person, RunOutcome, RunOverview, RunSummary } from "../model.ts"
import type { StreamedRun } from "../streamedSource.ts"
import { relist } from "../streamJson.ts"
import { describeChange, findComparison, listChanges, showRun, type ShownRun } from "./describeChanges.ts"
import { gatherNotCaptured } from "./describeNotCaptured.ts"
import { describePassedRules } from "./describePassedRules.ts"
import { describePerson } from "./describePerson.ts"
import { describeReviewers, type Reviewing } from "./describeReviewers.ts"
import { measureContent } from "./gatherSamples.ts"
import type { FindPicture } from "./pictures.ts"
import { readViews, type FoundView } from "./readViews.ts"
import { nameSeen } from "./readyDecisions.ts"
import { countGroups, countRun } from "./storyStates.ts"

/** Everything about a run that no decision changes. */
type ListedRun = Omit<
  RunBrief,
  "approvals" | "decisionCommits" | "firstPictures" | "openIssueCount" | "ownViews" | "stopped" | "view"
>

/** Finds only the outcome of a run, without reading a story. */
export async function findRunOutcome(run: SlicedRun): Promise<RunOutcome> {
  const { stories } = await run.saved.lines.readSums()

  return findOutcome(headOf(run), countRun(run, stories))
}

/** Finds what to know about a run before reviewing it. */
export const describeNote = (
  run: Pick<RunRecord, "environment" | "unreachableHosts">,
  { environmentChange }: Pick<RunSums, "environmentChange">
): string | null => describeUnreachableHosts(run) ?? explainChange(run, environmentChange)

export async function describeView(view: FoundView, run: ShownRun, findPicture: FindPicture): Promise<RunView> {
  return {
    ...view,
    preview: await Promise.all(
      view.preview.map(async (results) => withoutPassedRules(await describeChange(run, results, findPicture)))
    )
  }
}

/** They are most of what a list would send about a run, and only the review shows them. */
const withoutPassedRules = (change: Change): Change => ({
  ...change,
  shots: change.shots.map((shot) => ({ ...shot, passedRules: null }))
})

/** Describes a run without its results. */
export function summarizeView(run: ListedRun, view: RunView, me: Person, reviewing?: Reviewing): RunSummary {
  const outcome = findOutcome(run, view)
  const { counts, preview, storyCount } = view

  return {
    id: run.id,
    title: titleOf(run),
    branch: run.branch,
    isOnMain: isOnMain(run),
    pullRequest: run.pullRequest ?? null,
    commit: describeCommit(run),
    author: run.author && describePerson(run.author),
    reviewers: describeReviewers(run, me, outcome, reviewing),
    neededApprovals: 1,
    outcome,
    startedAt: run.startedAt,
    tookMs: run.captureMs,
    browser: describeBrowser(run.environment),
    comparedWith: null,
    note: run.note,
    counts,
    storyCount,
    preview
  }
}

/** Outside a git repository, there is neither an ID nor a message. */
export function describeCommit({ branch, commit, title }: Pick<RunRecord, "branch" | "commit" | "title">) {
  return { id: /^[\da-f]{7,}$/.test(commit) ? commit : null, title: title ?? `Run on ${branch}` }
}

/** Leaves out the parts of the version that say nothing to people. */
function describeBrowser(environment: CaptureEnvironment): string {
  return (environment.browsers ?? [environment])
    .map(({ browser, browserVersion }) => `${browserLabels[browser]} ${browserVersion.split(".")[0]}`)
    .join(", ")
}

/** Describes a run with everything that a review shows. Its changes are only read once someone asks for them. */
export async function describeRun(
  run: SlicedRun,
  me: Person,
  findPicture: FindPicture,
  reviewing?: Reviewing
): Promise<Omit<StreamedRun, "replacedBy" | "storybook">> {
  const head = headOf(run)

  const notCaptured = gatherNotCaptured()
  await gatherAll(run, [notCaptured])
  const { sums, views } = await readViews(run.saved, [run])
  const view = await describeView(views[0]!, showRun(run), findPicture)

  return {
    ...summarizeView({ ...head, note: describeNote(head, sums) }, view, me, reviewing),
    changes: relist(() => listChanges(run, findPicture)),
    rules: describePassedRules(head),
    notCaptured: notCaptured.finish(),
    progress: null,
    failure: null,
    canChangeReview: canChangeReview(head, reviewing),
    isFirst: sums.firstComponentCount !== null
  }
}

/** Describes a run for a review that reads its stories in parts. This doesn't read a single one. */
export async function describeOverview(
  run: SlicedRun,
  me: Person,
  { isOwnView, reviewing }: { reviewing: Reviewing | undefined; isOwnView: boolean }
): Promise<Omit<RunOverview, "replacedBy" | "storybook">> {
  const head = headOf(run)
  const { stories, ...sums } = await run.saved.lines.readSums()

  const { allFailedToLoad, failedStoryCount, failedCount, heldByIssuesCount, readyCount, waitingCount, ...counted } =
    countRun(run, stories)

  const note = describeNote(head, sums)

  return {
    ...omit(summarizeView({ ...head, note }, { ...counted, preview: [] }, me, reviewing), ["preview"]),
    groups: countGroups(run, stories),
    allFailedToLoad,
    failedCount,
    failedStoryCount,
    readyCount,
    waitingCount,
    heldByIssuesCount,
    seen: nameSeen(head, { version: sums.version, isOwnView, isWaiting: waitingCount > 0 }),
    rules: describePassedRules(head),
    notCaptured: sums.notCaptured && {
      since: shortenCommit(sums.notCaptured.since),
      componentCount: sums.notCaptured.count
    },
    firstComponentCount: sums.firstComponentCount,
    progress: null,
    failure: null,
    canChangeReview: canChangeReview(head, reviewing)
  }
}

const canChangeReview = (head: RunRecord, reviewing: Reviewing | undefined): boolean =>
  reviewing && head.answers ? canTakeBack(head, reviewing.myId) : head.beforeReview !== undefined && !head.isClosed

/** How many pixels changed in the mode that changed the most. In a new story, everything it draws counts. */
export function measureChange(results: readonly StoryResult[]): number {
  return Math.max(
    ...results.map((result) => {
      const comparison = findComparison(result)

      if (comparison?.status === "same") {
        return 0
      }

      return comparison?.status === "different" ? comparison.differentPixels : measureContent(result)
    })
  )
}

type Verdicts = Pick<RunView, "counts" | "isHeldBack">

function findOutcome(run: Pick<RunRecord, "isClosed" | "review">, { counts, isHeldBack }: Verdicts): RunOutcome {
  const waiting = run.isClosed ? "closed" : "review"

  if (counts.changed === 0) {
    return "unchanged"
  }

  if (counts.open > 0) {
    return waiting
  }

  // Without a submitted review, someone can still change a decision made in the terminal.
  if (counts.rejected > 0) {
    return run.review ? "rejected" : waiting
  }

  // Every picture is approved, and the approvals wait for someone who hasn't answered or who asked for changes.
  if (isHeldBack) {
    return run.review ? "rejected" : waiting
  }

  return "approved"
}

/** A pull request says what it is about. Its newest commit often only says what someone did last, such as a merge. */
export function titleOf({ pullRequest, title, branch }: Pick<RunRecord, "branch" | "pullRequest" | "title">): string {
  return pullRequest?.title ?? title ?? `Run on ${branch}`
}
