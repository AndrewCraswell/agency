import { orderBy } from "es-toolkit"
import type { Gatherer } from "../../slicedRun.ts"
import { commonCommit, shortenCommit } from "../../unchangedResults.ts"
import type { NotCaptured } from "../model.ts"
import { listStories } from "./describeChanges.ts"
import { describeStory } from "./describeStory.ts"

interface NotCapturedComponent {
  id: string
  name: string
  stories: string[]
}

/** Lists the stories that weren't captured in any mode. A story with one captured mode shows the others itself. */
export function gatherNotCaptured(): Gatherer<NotCaptured | null> {
  const components = new Map<string, NotCapturedComponent>()
  let since: string | null = null

  return {
    add(slice) {
      const stories = listStories(slice).filter((modes) =>
        modes.every(({ unchangedSince }) => unchangedSince !== undefined)
      )

      for (const modes of stories) {
        const [first] = modes
        const { id, component } = describeStory(first!)
        const known = components.get(id) ?? { id, name: component, stories: [] }

        for (const mode of modes) {
          since = commonCommit(since, mode.unchangedSince!)
        }

        known.stories.push(first!.name)
        components.set(id, known)
      }
    },
    finish: () =>
      since === null
        ? null
        : { since: shortenCommit(since), components: orderBy([...components.values()], ["name"], ["asc"]) }
  }
}
