import type { ResultKind, Tally } from "../../contracts/runLines.ts"
import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { SlicedRun } from "../../contracts/slicedRun.ts"
import { DecisionRefusedError } from "../../decisionRefused.ts"
import type { DecisionRule, ReviewDecision } from "../../engine/decisions.ts"
import { ChangedRunError } from "../../engine/expectVersion.ts"
import { listNewViolations } from "../../engine/gate.ts"
import { viewAs } from "../../engine/ownDecisions.ts"
import { changeSlices, groupStories, headOf, perSlice } from "../../slicedRun.ts"
import type { ReadyApproval } from "../model.ts"
import { isUncompared, needsPicture } from "./isUncompared.ts"
import type { FindPicture } from "./pictures.ts"
import { viewRunAs } from "./showOwnDecisions.ts"
import { describeState, knowStates, knowStatesIn, type FindState, type ShotState } from "./storyStates.ts"

/** Naming a story means reading it, and someone waits for the answer. */
const MOST_NAMED = 1000

/** What someone sees when there is nothing that they could approve all at once. */
const NOTHING = "nothing"

/** Someone sees what is decided about a run, or only what they decided themself while others have answered. */
const VIEWS = { all: "all", own: "own" }

/**
 * Names what someone sees in a run, so that approving everything that is ready can't cover more than that. Whoever sees
 * everyone's answers has answered, or doesn't have to anymore.
 */
export function nameSeen(
  { answers = [], startedAt }: Pick<RunRecord, "answers" | "startedAt">,
  { isOwnView, isWaiting, version }: { version: string; isOwnView: boolean; isWaiting: boolean }
): string {
  if (!isWaiting || (answers.length > 0 && !isOwnView)) {
    return NOTHING
  }

  return [isOwnView ? VIEWS.own : VIEWS.all, version, startedAt].join(" ")
}

function readSeen(seen: string) {
  const [view, version = "", startedAt = ""] = seen.split(" ")

  return { startedAt, version, isOwnView: view === VIEWS.own }
}

export interface DecisionOptions {
  findPicture: FindPicture
  /** Whose decisions these are, where several people review a run. */
  myId: string | undefined
}

/**
 * Finds a rule that approves everything that was ready in the run that someone opened, and that still is. It doesn't look at
 * the results, except to find approved pictures that are gone by now. Those changes stay open, too. The rule only counts for the run as it is saved now.
 */
export async function approveReady(
  run: SlicedRun,
  { ignoresIssuesWith, leavesOpen = {}, seen }: ReadyApproval,
  { findPicture, myId }: DecisionOptions
): Promise<DecisionRule> {
  if (seen === NOTHING) {
    return { find: () => [], storyIds: new Set() }
  }

  const viewOwn = (slice: RunRecord) => (myId === undefined ? slice : viewRunAs(slice, myId))
  const own = changeSlices(run, viewOwn)
  const { isOwnView, startedAt, version } = readSeen(seen)

  // The same stories can have other pictures when someone captures the run again, and the lines don't tell.
  if (startedAt !== headOf(run).startedAt) {
    throw new ChangedRunError()
  }

  /** The answers that a run has now say nothing about the ones that it had then. */
  const viewEarlier = (kinds: readonly ResultKind[]): RunRecord => {
    const standIns = run.saved.lines.toStandIns(kinds)

    return isOwnView
      ? {
          ...standIns,
          results: standIns.results.map((result, index) => viewAs(result, kinds[index]!.own?.[myId ?? ""]))
        }
      : standIns
  }

  const left = new Map(Object.entries(leavesOpen).map(([storyId, modes]) => [storyId, new Set(modes)]))

  const canApprove = ({ isHeldByIssues, isReady }: ShotState) =>
    isReady || (isHeldByIssues && ignoresIssuesWith !== undefined)

  for await (const [storyId, mode] of listNewlyReady(own, version, { canApprove, viewEarlier })) {
    left.set(storyId, new Set([...(left.get(storyId) ?? []), mode]))

    if (left.size > MOST_NAMED + Object.keys(leavesOpen).length) {
      throw new ChangedRunError()
    }
  }

  const storyIds = new Set([...left.keys(), ...(await listMixedStories(own, canApprove))])

  const createRule = (): DecisionRule => {
    const decideAll = perSlice((saved) => {
      const slice = viewOwn(saved)

      return new Map(
        groupStories(slice).flatMap((story) => {
          const { storyId } = story[0]!
          const { shots } = storyIds.has(storyId) ? describeState(slice, story) : describeAlone(slice, story)

          return story.flatMap((result, index) =>
            canApprove(shots[index]!) && !left.get(storyId)?.has(result.mode)
              ? [[result.key, approve(result, shots[index]!.isHeldByIssues ? ignoresIssuesWith : undefined)] as const]
              : []
          )
        })
      )
    })

    return { find: (key, saved) => decideAll(saved).get(key) ?? [], storyIds }
  }

  const uncompared = await listUncompared(own, createRule(), findPicture)

  for (const { mode, storyId } of uncompared) {
    left.set(storyId, new Set([...(left.get(storyId) ?? []), mode]))
    storyIds.add(storyId)
  }

  return createRule()
}

/**
 * Finds what a rule would approve although nobody can see what changed, because the approved picture is gone. It could still
 * have been there when the run was saved.
 */
async function listUncompared(
  { change, saved: slices }: SlicedRun,
  { find, storyIds }: DecisionRule,
  findPicture: FindPicture
): Promise<readonly StoryResult[]> {
  const listNeeding = (saved: RunRecord) =>
    change(saved).results.filter((result) => needsPicture(result) && find(result.key, saved).length > 0)

  const kinds = new Set(listNeeding(await slices.readKinds(storyIds)).map(({ key }) => key))
  const found: StoryResult[] = []

  for await (const saved of slices.readAlike(kinds, storyIds)) {
    const needing = listNeeding(saved)
    const areUncompared = await Promise.all(needing.map((result) => isUncompared(result, findPicture)))
    found.push(...needing.filter((_, index) => areUncompared[index]))

    if (found.length > MOST_NAMED) {
      throw new DecisionRefusedError(
        `More than ${MOST_NAMED.toLocaleString("en-US")} changes can’t be approved, because their approved pictures are missing.`
      )
    }
  }

  return found
}

/** What there is to decide about each mode when it doesn't matter what the others are like, as in most stories. */
const describeAlone = (slice: RunRecord, story: readonly StoryResult[]) => ({
  shots: story.map((result) => describeState(slice, [result]).shots[0]!)
})

function approve(result: StoryResult, reason: string | undefined): readonly ReviewDecision[] {
  const rules = reason === undefined ? [] : listNewViolations(result).map(({ rule }) => [rule, reason] as const)

  return [
    { key: result.key, part: "image", decision: "accepted" },
    { key: result.key, part: "violations", decision: "accepted", reasons: Object.fromEntries(rules) }
  ]
}

type CanApprove = (shot: ShotState) => boolean

/** Finds what someone could approve now, but not in the run as they saw it. */
async function* listNewlyReady(
  run: SlicedRun,
  version: string,
  { canApprove, viewEarlier }: { canApprove: CanApprove; viewEarlier: (kinds: readonly ResultKind[]) => RunRecord }
): AsyncGenerator<readonly [storyId: string, mode: string], void> {
  const changes = await run.saved.lines.readChangesSince(version)

  if (!changes) {
    throw new ChangedRunError()
  }

  for await (const { after, before } of changes) {
    const { find } = knowStates(run, after.kinds)
    const { find: findEarlier } = knowStatesIn(viewEarlier(before.kinds))

    for (const [index, { id, shots }] of after.lines.entries()) {
      const earlier = before.lines[index]

      // Decisions never move a story, so this is another run.
      if (earlier?.id !== id) {
        throw new ChangedRunError()
      }

      const now = find(shots.map(([, kind]) => kind)).shots
      const then = findEarlier(earlier.shots.map(([, kind]) => kind)).shots

      for (const [place, [mode]] of shots.entries()) {
        if (canApprove(now[place]!) && !canApprove(then[place]!)) {
          yield [id, mode]
        }
      }
    }
  }
}

/**
 * Finds the stories where what counts for one mode depends on the others, such as a flaky story that also changed in a mode
 * without the mark. A rule has to know them by name, because a kind only says something about one mode. There can be any
 * number of them: a rule that didn't name them would read the same pages.
 */
async function listMixedStories(run: SlicedRun, canApprove: CanApprove): Promise<readonly string[]> {
  const isMixed = (find: FindState, places: readonly number[]) =>
    find(places).shots.some((shot, index) => canApprove(shot) !== canApprove(find([places[index]!]).shots[0]!))

  function countMixed({ kinds, stories }: Tally): number {
    const { find } = knowStates(run, kinds)

    return stories.reduce((sum, [places, , count]) => sum + (isMixed(find, places) ? count : 0), 0)
  }

  const found: string[] = []

  for await (const { page } of run.saved.lines.readPages(countMixed)) {
    const { find } = knowStates(run, page.kinds)

    const mixed = page.lines.filter(({ shots }) =>
      isMixed(
        find,
        shots.map(([, kind]) => kind)
      )
    )

    found.push(...mixed.map(({ id }) => id))
  }

  return found
}
