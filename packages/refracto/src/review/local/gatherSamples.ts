import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import { keepBestOfGroups, type Compare } from "../keepBest.ts"
import { describeStory } from "./describeStory.ts"
import { findContent } from "./frameContent.ts"

/** One picture in a list is as wide as this many fit. */
export const SAMPLE_SIZE = 3

/**
 * Picks the captured results that show most, from as many kinds of components as it can, then from as many components. A
 * list shows the first ones. The others matter when more results come later.
 */
export function gatherSamples() {
  const compare: Compare<StoryResult> = (one, other) => measureContent(other) - measureContent(one)
  const kinds = keepBestOfGroups<StoryResult>(SAMPLE_SIZE, (result) => describeStory(result).kind, compare)
  const components = keepBestOfGroups<StoryResult>(SAMPLE_SIZE, (result) => describeStory(result).id, compare)

  return {
    add(this: void, { results }: Pick<RunRecord, "results">) {
      for (const result of results.filter(({ outcome }) => outcome.status === "captured")) {
        kinds.add(result)
        components.add(result)
      }
    },
    finish: (): readonly StoryResult[] => [...new Set([...kinds.best, ...components.best])]
  }
}

export function measureContent(result: StoryResult): number {
  const [, , width, height] = findContent(result) ?? [0, 0, 0, 0]

  return width * height
}
