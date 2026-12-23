import { groupBy, orderBy } from "es-toolkit"
import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { ProjectMode } from "../model.ts"
import { findApprovedPicture } from "./describeComponents.ts"
import { describeModes } from "./describeMode.ts"
import { findContent } from "./frameContent.ts"
import type { FindPicture } from "./pictures.ts"

/** Lists the modes of a run, each with a picture of the same story. */
export async function describeProjectModes(run: RunRecord, findPicture: FindPicture): Promise<ProjectMode[]> {
  const example = pickExample(run)

  return Promise.all(
    describeModes(run).map(async (mode) => {
      const result = example.find((candidate) => candidate.mode === mode.id)

      return { ...mode, picture: result ? await findApprovedPicture(run, result, findPicture) : null }
    })
  )
}

/** Picks the story that is in the most modes, and of those the one that shows the most. */
function pickExample({ results }: RunRecord): readonly StoryResult[] {
  const captured = results.filter(({ outcome }) => outcome.status === "captured")
  const stories = Object.values(groupBy(captured, ({ storyId }) => storyId))
  const [first = []] = orderBy(stories, [(modes) => modes.length, sizeOf], ["desc", "desc"])

  return first
}

function sizeOf([result]: readonly StoryResult[]): number {
  const [, , width, height] = (result && findContent(result)) ?? [0, 0, 0, 0]

  return width * height
}
