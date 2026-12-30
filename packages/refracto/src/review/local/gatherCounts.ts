import type { Gatherer } from "../../slicedRun.ts"
import { listStories } from "./describeChanges.ts"
import { describeStory } from "./describeStory.ts"

export interface RunCounts {
  storyCount: number
  screenshotCount: number
  componentCount: number
}

/** Counts what a run has, without the stories that don't exist anymore. */
export function gatherCounts(): Gatherer<RunCounts> {
  const counts = { storyCount: 0, screenshotCount: 0, componentCount: 0 }
  /** The stories of a component come one after the other. */
  let component: string | null = null

  return {
    add(slice) {
      const present = slice.results.filter(({ outcome }) => outcome.status !== "removed")
      counts.screenshotCount += present.length

      for (const [first] of listStories({ results: present })) {
        const { id } = describeStory(first!)
        counts.storyCount += 1
        counts.componentCount += id === component ? 0 : 1
        component = id
      }
    },
    finish: () => counts
  }
}
