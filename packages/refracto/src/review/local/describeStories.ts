import type { StoryResult } from "../../contracts/runRecord.ts"
import type { SlicedRun } from "../../contracts/slicedRun.ts"
import { headOf, readSlices } from "../../slicedRun.ts"
import type { StoryInReview } from "../briefStore.ts"
import type { StoryOutline } from "../model.ts"
import type { StreamedSearchable } from "../streamedSource.ts"
import { relist } from "../streamJson.ts"
import { findApprovedPicture } from "./approvedPicture.ts"
import { findStory, listStories } from "./describeChanges.ts"
import { describeStory } from "./describeStory.ts"
import type { FindPicture } from "./pictures.ts"

/** Describes every story of the project, and those that a run in review adds. The newest of those runs comes first. */
export function describeStories(
  latest: SlicedRun | null,
  waiting: readonly StoryInReview[],
  findPicture: FindPicture
): Pick<StreamedSearchable, "findStoryPicture" | "stories"> {
  const newest = new Map(waiting.toReversed().map((story) => [story.id, story]))

  const openChangeOf = (id: string) => {
    const story = newest.get(id)

    return story ? { runId: story.runId, changeId: id } : null
  }

  async function* listOutlines(): AsyncGenerator<StoryOutline, void> {
    const added = new Map(waiting.toReversed().map((story) => [story.id, story]))

    if (latest) {
      for await (const [slice] of readSlices(latest)) {
        for (const [first] of listStories(slice).map(findPresent)) {
          if (first) {
            added.delete(first.storyId)
            yield { ...describeOutline(first), openChange: openChangeOf(first.storyId) }
          }
        }
      }
    }

    for (const { id, name, component } of waiting) {
      if (added.delete(id)) {
        yield { id, name, component, openChange: openChangeOf(id) }
      }
    }
  }

  return {
    stories: relist(listOutlines),
    async findStoryPicture(storyId) {
      const [result] = findPresent((latest && (await findStory(latest, storyId))) ?? [])

      return latest && result
        ? findApprovedPicture(headOf(latest), result, findPicture)
        : (waiting.find(({ id }) => id === storyId)?.picture ?? null)
    }
  }
}

/** The results of a story in the modes that still have it. */
const findPresent = (results: readonly StoryResult[]) => results.filter(({ outcome }) => outcome.status !== "removed")

function describeOutline(result: StoryResult): Omit<StoryOutline, "openChange"> {
  const { id, component, kind } = describeStory(result)

  return { id: result.storyId, name: result.name, component: { id, name: component, kind } }
}
