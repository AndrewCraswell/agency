import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { SlicedRun } from "../../contracts/slicedRun.ts"
import { headOf, readChanges } from "../../slicedRun.ts"
import type { ComponentChange, WaitingStory } from "../briefStore.ts"
import { findApprovedPicture, isApprovedChange } from "./approvedPicture.ts"
import { describeChange, findVerdict, isChange, listStories, showRun, type ShownRun } from "./describeChanges.ts"
import { describeStory } from "./describeStory.ts"
import { isWaiting } from "./findReplacedRuns.ts"
import type { FindPicture } from "./pictures.ts"

/** What a run does to one component, before anyone looked for the pictures of it. */
interface FoundChange {
  componentId: string
  /** The first story that the run changes. */
  changeId: string | null
  /** One result of each story that nobody has decided on. */
  open: StoryResult[]
  approved: StoryResult | null
}

/**
 * Says what a run does to each component, for pages that show many runs at once. It only has the components where someone
 * approved a change, or still has to look at one.
 */
export async function* describeRunChanges(
  run: SlicedRun,
  findPicture: FindPicture
): AsyncGenerator<ComponentChange, void> {
  const shown = showRun(run)

  for await (const change of findChanges(run)) {
    const { approved, changeId, componentId, open } = change

    if (approved || (changeId !== null && open.length > 0)) {
      yield {
        componentId,
        waiting:
          changeId !== null && open.length > 0
            ? {
                changeId,
                stories: await Promise.all(
                  open.map(async (result) => describeWaitingStory(shown.head, result, findPicture))
                )
              }
            : null,
        approved: approved && (await describeApproved(shown, approved, findPicture))
      }
    }
  }
}

/** The stories of a component come one after the other, but not always in one slice. */
async function* findChanges(run: SlicedRun): AsyncGenerator<FoundChange, void> {
  const isOpen = isWaiting(headOf(run))
  let found: FoundChange | null = null

  for await (const [slice] of readChanges(run)) {
    for (const results of listStories(slice)) {
      const [first] = results
      const { id: componentId } = describeStory(first!)

      if (found && found.componentId !== componentId) {
        yield found
        found = null
      }

      found ??= { componentId, changeId: null, open: [], approved: null }
      found.approved ??= results.find(isApprovedChange) ?? null

      if (isOpen && results.some(isChange)) {
        found.changeId ??= first!.storyId

        if (results.some((result) => isChange(result) && findVerdict(slice, result) === null)) {
          found.open.push(first!)
        }
      }
    }
  }

  if (found) {
    yield found
  }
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
  run: ShownRun,
  changed: StoryResult,
  findPicture: FindPicture
): Promise<ComponentChange["approved"]> {
  const { review, startedAt } = run.head
  const { shots } = await describeChange(run, [changed], findPicture)

  // Only a review shows the rules that a story passes, and they are most of what this would keep.
  return { at: review?.submittedAt ?? startedAt, shot: { ...shots[0]!, passedRules: null } }
}
