import { groupBy } from "es-toolkit"
import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { ComponentChange, WaitingStory } from "../briefStore.ts"
import { findApprovedPicture, isApprovedChange } from "./approvedPicture.ts"
import { describeChange, findVerdict, isChange, listChangedStories } from "./describeChanges.ts"
import { describeStory } from "./describeStory.ts"
import { isWaiting } from "./findReplacedRuns.ts"
import type { FindPicture } from "./pictures.ts"

/**
 * Says what a run does to each component, for pages that show many runs at once. It only has the components where someone
 * approved a change, or still has to look at one.
 */
export async function describeRunChanges(
  run: RunRecord,
  findPicture: FindPicture
): Promise<readonly ComponentChange[]> {
  const waiting = isWaiting(run) ? listChangedStories(run) : []
  const waitingByComponent = groupBy(waiting, (results) => componentOf(results[0]!))
  const approvedByComponent = groupBy(run.results.filter(isApprovedChange), componentOf)
  const componentIds = new Set([...Object.keys(waitingByComponent), ...Object.keys(approvedByComponent)])

  const changes = await Promise.all(
    [...componentIds].map(async (componentId): Promise<ComponentChange> => ({
      componentId,
      waiting: await describeWaiting(run, waitingByComponent[componentId] ?? [], findPicture),
      approved: await describeApproved(run, approvedByComponent[componentId]?.[0], findPicture)
    }))
  )

  return changes.filter(({ waiting: isLeft, approved }) => isLeft || approved)
}

const componentOf = (result: StoryResult) => describeStory(result).id

async function describeWaiting(
  run: RunRecord,
  changed: readonly (readonly StoryResult[])[],
  findPicture: FindPicture
): Promise<ComponentChange["waiting"]> {
  const open = changed.filter((results) =>
    results.some((result) => isChange(result) && findVerdict(run, result) === null)
  )

  return open.length > 0
    ? {
        changeId: changed[0]![0]!.storyId,
        stories: await Promise.all(open.map(async (results) => describeWaitingStory(run, results[0]!, findPicture)))
      }
    : null
}

async function describeWaitingStory(
  run: RunRecord,
  result: StoryResult,
  findPicture: FindPicture
): Promise<WaitingStory> {
  const { id, component, kind } = describeStory(result)

  return {
    id: result.storyId,
    name: result.name,
    component: { id, name: component, kind },
    picture: await findApprovedPicture(run, result, findPicture)
  }
}

async function describeApproved(
  run: RunRecord,
  changed: StoryResult | undefined,
  findPicture: FindPicture
): Promise<ComponentChange["approved"]> {
  if (!changed) {
    return null
  }

  const { shots } = await describeChange(run, [changed], findPicture)

  // Only a review shows the rules that a story passes, and they are most of what this would keep.
  return { at: run.review?.submittedAt ?? run.startedAt, shot: { ...shots[0]!, passedRules: null } }
}
