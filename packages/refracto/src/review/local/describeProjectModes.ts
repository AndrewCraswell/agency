import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { Gatherer } from "../../slicedRun.ts"
import { keepBest } from "../keepBest.ts"
import type { Mode, ProjectMode } from "../model.ts"
import { findApprovedPicture } from "./approvedPicture.ts"
import { listStories } from "./describeChanges.ts"
import { describeModes } from "./describeMode.ts"
import { findContent } from "./frameContent.ts"
import type { FindPicture } from "./pictures.ts"

/** Counts the stories in each mode of a run. */
export function gatherModes(run: RunRecord): Gatherer<readonly Mode[]> {
  let modes = describeModes(run)

  return {
    add(slice) {
      const added = describeModes(slice)
      modes = modes.map((mode, index) => ({ ...mode, storyCount: mode.storyCount + added[index]!.storyCount }))
    },
    finish: () => modes
  }
}

/** Picks the story that is in the most modes, and of those the one that shows the most. */
export function gatherExample(): Gatherer<readonly StoryResult[]> {
  const { add, best } = keepBest<readonly StoryResult[]>(
    1,
    (one, other) => other.length - one.length || sizeOf(other) - sizeOf(one)
  )

  return {
    add({ results }) {
      const captured = results.filter(({ outcome }) => outcome.status === "captured")
      listStories({ results: captured }).forEach(add)
    },
    finish: () => best[0] ?? []
  }
}

/** Shows each mode with a picture of the same story. */
export const describeProjectModes = (
  run: RunRecord,
  modes: readonly Mode[],
  example: readonly StoryResult[],
  findPicture: FindPicture
): Promise<ProjectMode[]> =>
  Promise.all(
    modes.map(async (mode) => {
      const result = example.find((candidate) => candidate.mode === mode.id)

      return { ...mode, picture: result ? await findApprovedPicture(run, result, findPicture) : null }
    })
  )

function sizeOf([result]: readonly StoryResult[]): number {
  const [, , width, height] = (result && findContent(result)) ?? [0, 0, 0, 0]

  return width * height
}
