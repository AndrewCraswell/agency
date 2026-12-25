import { groupBy, orderBy } from "es-toolkit"
import type { RunRecord } from "../../contracts/runRecord.ts"
import { shortenCommit } from "../../unchangedResults.ts"
import type { NotCaptured } from "../model.ts"
import { describeStory } from "./describeStory.ts"

/** Lists the stories that weren't captured in any mode. A story with one captured mode shows the others itself. */
export function describeNotCaptured({ results }: Pick<RunRecord, "results">): NotCaptured | null {
  const stories = Object.values(groupBy(results, ({ storyId }) => storyId))
    .filter((modes) => modes.every(({ unchangedSince }) => unchangedSince !== undefined))
    .map(([first]) => first!)

  const [first] = stories

  if (!first) {
    return null
  }

  const components = Object.values(groupBy(stories, (story) => describeStory(story).id)).map((group) => {
    const { id, component } = describeStory(group[0]!)

    return { id, name: component, stories: group.map(({ name }) => name) }
  })

  return { since: shortenCommit(first.unchangedSince!), components: orderBy(components, ["name"], ["asc"]) }
}
