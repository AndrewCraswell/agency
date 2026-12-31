import type { ResultKind, Tally } from "../../contracts/runLines.ts"
import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { SlicedRun } from "../../contracts/slicedRun.ts"
import { hasFailedAccessibility } from "../../engine/gate.ts"
import type { RunView } from "../briefStore.ts"
import type { Verdict } from "../model.ts"
import { findBlock, groupOf, verdictOf, type Block, type ReviewGroupId } from "../storyGroups.ts"
import { isShotWaiting, NO_DECISIONS } from "../verdicts.ts"
import { describeDecisions, isChange, isShown } from "./describeChanges.ts"

/** How far the review of one mode is. */
export interface ShotState {
  /** What a list of runs counts. */
  isChange: boolean
  verdict: Verdict | null
  isWaiting: boolean
  /** It waits, and nothing holds it up. */
  isReady: boolean
  didNotLoad: boolean
  failed: boolean
  /** It waits, and only new issues hold it up that someone can ignore. */
  isHeldByIssues: boolean
}

/** How far the review of a story is. */
export interface StoryState {
  /** Null for a story that no review shows, such as one that only looked different once. */
  group: ReviewGroupId | null
  verdict: Verdict | null
  /** What holds up the first mode that waits. */
  block: Block | null
  /** In the order of the story's results. */
  shots: readonly ShotState[]
}

export function describeState(
  run: Pick<RunRecord, "missingPictures" | "review">,
  results: readonly StoryResult[]
): StoryState {
  const change = describeDecisions(run, results)

  const found = change.shots.map((shot, index) => {
    const isWaiting = isShotWaiting({ change, shot }, NO_DECISIONS)
    const block = isWaiting ? findBlock({ change, shot }, NO_DECISIONS) : null

    return {
      block,
      state: {
        isChange: isChange(results[index]!),
        verdict: shot.verdict,
        isWaiting,
        isReady: isWaiting && block === null,
        didNotLoad: change.failure !== null,
        failed: block?.tab === "tests",
        isHeldByIssues: block?.tab === "accessibility" && !hasFailedAccessibility(results[index]!)
      }
    }
  })

  const block = found.find((shot) => shot.block !== null)?.block ?? null
  const group = groupOf(change, NO_DECISIONS)

  return {
    group: isShown(results) ? findShownGroup(group, block) : null,
    verdict: verdictOf(change, NO_DECISIONS),
    block,
    shots: found.map(({ state }) => state)
  }
}

const findShownGroup = (group: ReviewGroupId, block: Block | null): ReviewGroupId =>
  group === "change" && block ? "attention" : group

/** Finds the state of a story from the places that its results have in a list of kinds. */
export type FindState = (places: readonly number[]) => StoryState

export interface KnownStates {
  /** The stand-ins for the kinds, in their order. */
  slice: RunRecord
  find: FindState
}

/**
 * Finds the states of stories from the kinds of their results. Thousands of stories have the same few kinds, so it works
 * each state out once.
 */
export const knowStates = (run: SlicedRun, kinds: readonly ResultKind[]): KnownStates =>
  knowStatesIn(run.change(run.saved.lines.toStandIns(kinds)))

/** Does the same with stand-ins that someone has made. */
export function knowStatesIn(slice: RunRecord): KnownStates {
  const known = new Map<string, StoryState>()

  return {
    slice,
    find(places) {
      const name = places.join(" ")

      // Together, the stand-ins have to be one story in several modes.
      const state =
        known.get(name) ??
        describeState(
          slice,
          places.map((place, index) => ({ ...slice.results[place]!, storyId: "", mode: String(index) }))
        )

      known.set(name, state)

      return state
    }
  }
}

export type GroupCounts = Readonly<Record<ReviewGroupId, number>>

/** Counts the stories of each group in a tally. */
export function countGroups(run: SlicedRun, { kinds, stories }: Tally): GroupCounts {
  const { find } = knowStates(run, kinds)
  const counts = noStories()

  for (const [places, , count] of stories) {
    const { group } = find(places)

    if (group) {
      counts[group] += count
    }
  }

  return counts
}

export const noStories = (): Record<ReviewGroupId, number> => ({ attention: 0, change: 0, flaky: 0, known: 0, done: 0 })

export interface CountedRun extends Omit<RunView, "preview"> {
  /** How many screenshots wait for a decision. */
  failedCount: number
  allFailedToLoad: boolean
  failedStoryCount: number
  waitingCount: number
  /** How many of them someone can approve right away. */
  readyCount: number
  /** How many more they could approve by ignoring new issues. */
  heldByIssuesCount: number
}

/** Counts what is decided in a run from its sums. */
export function countRun(run: SlicedRun, { kinds, stories }: Tally): CountedRun {
  const { find, slice } = knowStates(run, kinds)
  const verdicts = { approved: 0, rejected: 0, open: 0 }
  let failedCount = 0
  let allFailedToLoad = true
  let failedStoryCount = 0
  let storyCount = 0
  let waitingCount = 0
  let readyCount = 0
  let heldByIssuesCount = 0

  for (const [places, resultCounts, count] of stories) {
    const { shots } = find(places)
    failedStoryCount += shots.some((shot) => shot.failed) ? count : 0
    storyCount += shots.some((shot) => shot.isChange) ? count : 0

    for (const [index, shot] of shots.entries()) {
      const shotCount = resultCounts[index]!
      verdicts[shot.verdict ?? "open"] += shot.isChange ? shotCount : 0

      if (shot.failed && !shot.didNotLoad) {
        allFailedToLoad = false
      }

      failedCount += shot.failed ? shotCount : 0
      waitingCount += shot.isWaiting ? shotCount : 0
      readyCount += shot.isReady ? shotCount : 0
      heldByIssuesCount += shot.isHeldByIssues ? shotCount : 0
    }
  }

  return {
    counts: { changed: verdicts.approved + verdicts.rejected + verdicts.open, ...verdicts },
    isHeldBack: slice.results.some(({ heldApprovals }) => heldApprovals),
    storyCount,
    allFailedToLoad,
    failedCount,
    failedStoryCount,
    waitingCount,
    readyCount,
    heldByIssuesCount
  }
}
