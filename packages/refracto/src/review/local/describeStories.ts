import { groupBy, uniqBy } from "es-toolkit"
import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { StoryInReview } from "../briefStore.ts"
import type { StoryOutline } from "../model.ts"
import type { Searchable } from "../source.ts"
import { findApprovedPicture } from "./approvedPicture.ts"
import { describeStory } from "./describeStory.ts"
import type { FindPicture } from "./pictures.ts"

/** Describes every story of the project, and those that a run in review adds. The newest of those runs comes first. */
export function describeStories(
  latest: RunRecord | null,
  waiting: readonly StoryInReview[],
  findPicture: FindPicture
): Pick<Searchable, "findStoryPicture" | "stories"> {
  const present = new Map(latest && listStories(latest).map((result) => [result.storyId, result]))
  const openRuns = new Map(waiting.toReversed().map(({ id, runId }) => [id, runId]))

  const outlines = [
    ...[...present.values()].map(describeOutline),
    ...waiting.map(({ id, name, component }) => ({ id, name, component }))
  ]

  return {
    stories: uniqBy(outlines, ({ id }) => id).map((story) => {
      const runId = openRuns.get(story.id)

      return { ...story, openChange: runId ? { runId, changeId: story.id } : null }
    }),
    async findStoryPicture(storyId) {
      const result = present.get(storyId)

      return latest && result
        ? findApprovedPicture(latest, result, findPicture)
        : (waiting.find(({ id }) => id === storyId)?.picture ?? null)
    }
  }
}

/** One result of each story that still exists. */
function listStories({ results }: RunRecord): StoryResult[] {
  const present = results.filter(({ outcome }) => outcome.status !== "removed")

  return Object.values(groupBy(present, ({ storyId }) => storyId)).map(([first]) => first!)
}

function describeOutline(result: StoryResult): Omit<StoryOutline, "openChange"> {
  const { id, component, kind } = describeStory(result)

  return { id: result.storyId, name: result.name, component: { id, name: component, kind } }
}
