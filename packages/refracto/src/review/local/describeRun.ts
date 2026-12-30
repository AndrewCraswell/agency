import { capitalize, orderBy, uniq, uniqBy } from "es-toolkit"
import type { CaptureEnvironment } from "../../contracts/baselines.ts"
import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import { canTakeBack } from "../../engine/answers.ts"
import { describeEnvironmentChange } from "../../engine/environmentChange.ts"
import { isFirstRun } from "../../engine/firstRun.ts"
import { hasNewFailure } from "../../engine/gate.ts"
import { isOnMain } from "../../engine/mainBranch.ts"
import { describeUnreachableHosts } from "../../engine/unreachableHosts.ts"
import type { RunBrief, RunView } from "../briefStore.ts"
import type { Change, Person, RunDetails, RunOutcome, RunSummary, Verdict } from "../model.ts"
import {
  describeChange,
  findComparison,
  findVerdict,
  isChange,
  listChangedStories,
  listStoriesSetAside
} from "./describeChanges.ts"
import { describeNotCaptured } from "./describeNotCaptured.ts"
import { describePassedRules } from "./describePassedRules.ts"
import { describePerson } from "./describePerson.ts"
import { describeReviewers, type Reviewing } from "./describeReviewers.ts"
import { describeStory } from "./describeStory.ts"
import { findContent } from "./frameContent.ts"
import type { FindPicture } from "./pictures.ts"

const PREVIEW_SIZE = 4

/** One picture in a list is as wide as this many fit. */
const SAMPLE_SIZE = 3

/** Everything about a run that no decision changes. */
type ListedRun = Omit<
  RunBrief,
  "approvals" | "decisionCommits" | "firstPictures" | "openIssueCount" | "ownViews" | "stopped" | "view"
>

/** Describes a run for a list. It reads only the pictures that a list shows. */
export async function summarizeForReview(
  run: RunRecord,
  me: Person,
  findPicture: FindPicture,
  reviewing?: Reviewing
): Promise<RunSummary> {
  return summarizeView({ ...run, note: describeNote(run) }, await describeView(run, findPicture), me, reviewing)
}

/** Counts what is decided in a run, and picks what a list shows of it. */
export async function describeView(run: RunRecord, findPicture: FindPicture): Promise<RunView> {
  const verdicts = run.results.filter(isChange).map((result) => findVerdict(run, result))
  const count = (wanted: Verdict | null) => verdicts.filter((verdict) => verdict === wanted).length
  const preview = verdicts.length === 0 ? pickSamples(run) : pickPreview(run)

  return {
    counts: {
      changed: verdicts.length,
      approved: count("approved"),
      rejected: count("rejected"),
      open: count(null)
    },
    storyCount: listChangedStories(run).length,
    isHeldBack: run.results.some(({ heldApprovals }) => heldApprovals),
    preview: await Promise.all(
      preview.map(async (results) => withoutPassedRules(await describeChange(run, results, findPicture)))
    )
  }
}

/** They are most of what a list would send about a run, and only the review shows them. */
const withoutPassedRules = (change: Change): Change => ({
  ...change,
  shots: change.shots.map((shot) => ({ ...shot, passedRules: null }))
})

export const describeNote = (run: RunRecord) => describeUnreachableHosts(run) ?? describeEnvironmentChange(run)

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
function describeBrowser({ browser, browserVersion }: CaptureEnvironment): string {
  return `${capitalize(browser)} ${browserVersion.split(".")[0]}`
}

export async function describeRun(
  run: RunRecord,
  me: Person,
  findPicture: FindPicture,
  reviewing?: Reviewing
): Promise<Omit<RunDetails, "replacedBy" | "storybook">> {
  const [summary, changes] = await Promise.all([
    summarizeForReview(run, me, findPicture, reviewing),
    Promise.all(
      [...listChangedStories(run), ...listStoriesSetAside(run)].map((results) =>
        describeChange(run, results, findPicture)
      )
    )
  ])

  return {
    ...summary,
    changes,
    rules: describePassedRules(run),
    notCaptured: describeNotCaptured(run),
    progress: null,
    failure: null,
    canChangeReview:
      reviewing && run.answers ? canTakeBack(run, reviewing.myId) : run.beforeReview !== undefined && !run.isClosed,
    isFirst: isFirstRun(run)
  }
}

/**
 * Picks the stories that show best what a run changed: the ones without a decision, one for each component before a
 * second one of the same, and the largest change first. A story that failed isn't finished, so it comes last.
 */
function pickPreview(run: RunRecord): StoryResult[][] {
  const largestFirst = orderBy(listChangedStories(run), [measureChange], ["desc"])
  const seen = new Set<string>()

  const ranked = largestFirst.map((story) => {
    const { id } = describeStory(story[0]!)
    const isRepeat = seen.has(id)
    seen.add(id)

    return {
      story,
      isDecided: story.filter(isChange).every((result) => findVerdict(run, result) !== null),
      hasFailed: story.some(hasNewFailure),
      isRepeat
    }
  })

  return orderBy(ranked, ["isDecided", "hasFailed", "isRepeat"], ["asc", "asc", "asc"])
    .slice(0, PREVIEW_SIZE)
    .map(({ story }) => story)
}

/** Picks a few pictures of a run that changed none, from as many kinds of components as it can, and the largest first. */
function pickSamples({ results }: RunRecord): StoryResult[][] {
  const captured = results.filter(({ outcome }) => outcome.status === "captured")
  const largestFirst = orderBy(captured, [measureContent], ["desc"])
  const components = uniqBy(largestFirst, (result) => describeStory(result).id)
  const kinds = uniqBy(components, (result) => describeStory(result).kind)

  return uniq([...kinds, ...components])
    .slice(0, SAMPLE_SIZE)
    .map((result) => [result])
}

/** How many pixels changed in the mode that changed the most. In a new story, everything it draws counts. */
function measureChange(results: readonly StoryResult[]): number {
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

function measureContent(result: StoryResult): number {
  const [, , width, height] = findContent(result) ?? [0, 0, 0, 0]

  return width * height
}

function findOutcome(run: Pick<RunRecord, "isClosed" | "review">, { counts, isHeldBack }: RunView): RunOutcome {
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
