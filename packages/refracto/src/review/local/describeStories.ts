import { groupBy, uniqBy } from "es-toolkit"
import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { Searchable } from "../source.ts"
import { findApprovedPicture, listWaitingStories, type SavedStory } from "./describeComponents.ts"
import { describeStory } from "./describeStory.ts"
import { findMainRun } from "./findOpenViolations.ts"
import type { FindPicture } from "./pictures.ts"

/** Describes every story on the main branch, and those that a run in review adds. */
export function describeStories(
  runs: readonly RunRecord[],
  findPicture: FindPicture
): Pick<Searchable, "findStoryPicture" | "stories"> {
  const latest = findMainRun(runs)
  const waiting = listWaitingStories(runs)
  const stories = uniqBy([...(latest ? listStories(latest) : []), ...waiting], idOf)
  const openRuns = new Map(waiting.toReversed().map((story) => [idOf(story), story.run.id]))

  return {
    stories: stories.map((story) => {
      const { id, component, kind } = describeStory(story.results[0]!)
      const storyId = idOf(story)
      const runId = openRuns.get(storyId)

      return {
        id: storyId,
        name: story.results[0]!.name,
        component: { id, name: component, kind },
        openChange: runId ? { runId, changeId: storyId } : null
      }
    }),
    async findStoryPicture(storyId) {
      const story = stories.find((candidate) => idOf(candidate) === storyId)

      return story ? findApprovedPicture(story.run, story.results[0]!, findPicture) : null
    }
  }
}

function listStories(run: RunRecord): SavedStory[] {
  const present = run.results.filter(({ outcome }) => outcome.status !== "removed")

  return Object.values(groupBy(present, ({ storyId }) => storyId)).map((results) => ({ run, results }))
}

function idOf({ results }: SavedStory): StoryResult["storyId"] {
  return results[0]!.storyId
}
