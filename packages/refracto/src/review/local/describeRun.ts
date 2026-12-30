import { capitalize } from "es-toolkit"
import type { CaptureEnvironment } from "../../contracts/baselines.ts"
import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { SlicedRun } from "../../contracts/slicedRun.ts"
import { canTakeBack } from "../../engine/answers.ts"
import { gatherEnvironmentChange } from "../../engine/environmentChange.ts"
import { gatherFirstRun } from "../../engine/firstRun.ts"
import { hasNewFailure } from "../../engine/gate.ts"
import { isOnMain } from "../../engine/mainBranch.ts"
import { describeUnreachableHosts } from "../../engine/unreachableHosts.ts"
import { gatherAll, headOf, readKinds, type Gatherer } from "../../slicedRun.ts"
import type { RunBrief, RunView } from "../briefStore.ts"
import { keepBest, type Compare } from "../keepBest.ts"
import type { Change, Person, RunOutcome, RunSummary } from "../model.ts"
import type { StreamedRun } from "../streamedSource.ts"
import { relist } from "../streamJson.ts"
import {
  describeChange,
  findComparison,
  findVerdict,
  isChange,
  listChangedStories,
  listChanges,
  showRun,
  type ShownRun
} from "./describeChanges.ts"
import { gatherNotCaptured } from "./describeNotCaptured.ts"
import { describePassedRules } from "./describePassedRules.ts"
import { describePerson } from "./describePerson.ts"
import { describeReviewers, type Reviewing } from "./describeReviewers.ts"
import { describeStory } from "./describeStory.ts"
import { gatherSamples, measureContent, SAMPLE_SIZE } from "./gatherSamples.ts"
import type { FindPicture } from "./pictures.ts"

const PREVIEW_SIZE = 4

/** Everything about a run that no decision changes. */
type ListedRun = Omit<
  RunBrief,
  "approvals" | "decisionCommits" | "firstPictures" | "openIssueCount" | "ownViews" | "stopped" | "view"
>

/** What is decided in a run, and the stories to show of it. */
export interface FoundView extends Omit<RunView, "preview"> {
  preview: readonly (readonly StoryResult[])[]
}

/** Counts what is decided in a run, and picks what a list shows of it. */
export function gatherView(): Gatherer<FoundView> {
  const counts = gatherCounts()
  const changes = gatherPreview()
  const samples = gatherSamples()
  let storyCount = 0

  return {
    add(slice) {
      counts.add(slice)
      storyCount += listChangedStories(slice).length
      changes.add(slice)
      samples.add(slice)
    },
    finish() {
      const found = counts.finish()

      return {
        ...found,
        storyCount,
        preview:
          found.counts.changed === 0
            ? samples
                .finish()
                .slice(0, SAMPLE_SIZE)
                .map((result) => [result])
            : changes.finish()
      }
    }
  }
}

type Verdicts = Pick<RunView, "counts" | "isHeldBack">

function gatherCounts(): Gatherer<Verdicts> {
  const verdicts = { approved: 0, rejected: 0, open: 0 }
  let isHeldBack = false

  return {
    add(slice) {
      for (const result of slice.results.filter(isChange)) {
        verdicts[findVerdict(slice, result) ?? "open"] += 1
      }

      isHeldBack ||= slice.results.some(({ heldApprovals }) => heldApprovals)
    },
    finish: () => ({
      counts: { changed: verdicts.approved + verdicts.rejected + verdicts.open, ...verdicts },
      isHeldBack
    })
  }
}

/** Finds only the outcome of a run. One result of each kind is enough for it, so this doesn't read the others. */
export async function findRunOutcome(run: SlicedRun): Promise<RunOutcome> {
  const { add, finish } = gatherCounts()

  for await (const [slice] of readKinds(run)) {
    add(slice)
  }

  return findOutcome(headOf(run), finish())
}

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

/** Finds what to know about a run before reviewing it. */
export function gatherNote(run: Pick<RunRecord, "environment" | "unreachableHosts">): Gatherer<string | null> {
  const { add, finish } = gatherEnvironmentChange(run)

  return { add, finish: () => describeUnreachableHosts(run) ?? finish() }
}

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

/** Describes a run with everything that a review shows. Its changes are only read once someone asks for them. */
export async function describeRun(
  run: SlicedRun,
  me: Person,
  findPicture: FindPicture,
  reviewing?: Reviewing
): Promise<Omit<StreamedRun, "replacedBy" | "storybook">> {
  const head = headOf(run)

  const view = gatherView()
  const note = gatherNote(head)
  const notCaptured = gatherNotCaptured()
  const first = gatherFirstRun()
  await gatherAll(run, [view, note, notCaptured, first])
  const shown = await describeView(view.finish(), showRun(run), findPicture)

  return {
    ...summarizeView({ ...head, note: note.finish() }, shown, me, reviewing),
    changes: relist(() => listChanges(run, findPicture)),
    rules: describePassedRules(head),
    notCaptured: notCaptured.finish(),
    progress: null,
    failure: null,
    canChangeReview:
      reviewing && head.answers ? canTakeBack(head, reviewing.myId) : head.beforeReview !== undefined && !head.isClosed,
    isFirst: first.finish()
  }
}

interface RankedStory {
  story: readonly StoryResult[]
  size: number
  isDecided: boolean
  hasFailed: boolean
  isRepeat: boolean
  index: number
}

const compareStories: Compare<RankedStory> = (one, other) =>
  Number(one.isDecided) - Number(other.isDecided) ||
  Number(one.hasFailed) - Number(other.hasFailed) ||
  Number(one.isRepeat) - Number(other.isRepeat) ||
  other.size - one.size ||
  one.index - other.index

/**
 * Picks the stories that show best what a run changed: the ones without a decision, one for each component before a
 * second one of the same, and the largest change first. A story that failed isn't finished, so it comes last.
 */
function gatherPreview(): Gatherer<FoundView["preview"]> {
  const { add, best } = keepBest(PREVIEW_SIZE, compareStories)
  /** The largest change of the component that passes by. The stories of a component come one after the other. */
  let largest: { component: string; ranked: RankedStory } | null = null
  let index = 0

  return {
    add(slice) {
      for (const story of listChangedStories(slice)) {
        const { id: component } = describeStory(story[0]!)

        const ranked: RankedStory = {
          story,
          size: measureChange(story),
          isDecided: story.filter(isChange).every((result) => findVerdict(slice, result) !== null),
          hasFailed: story.some(hasNewFailure),
          isRepeat: false,
          index
        }

        index += 1

        if (largest?.component === component && largest.ranked.size >= ranked.size) {
          add({ ...ranked, isRepeat: true })
        } else {
          if (largest) {
            add({ ...largest.ranked, isRepeat: largest.component === component })
          }

          largest = { component, ranked }
        }
      }
    },
    finish() {
      if (largest) {
        add(largest.ranked)
      }

      return best.map(({ story }) => story)
    }
  }
}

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
