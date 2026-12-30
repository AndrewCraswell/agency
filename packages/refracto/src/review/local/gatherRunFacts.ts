import type { ComponentLine, EnvironmentChange, FirstComponentLine, StoryLine } from "../../contracts/runLines.ts"
import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import { countEnvironmentChange } from "../../engine/environmentChange.ts"
import { isFirstRun } from "../../engine/firstRun.ts"
import { gatherFirstComponents, gatherNotCapturedComponents } from "./storyLine.ts"

/** What to know about all stories of a run, and that no decision changes. */
export interface RunFacts {
  /** Every component by name. Only for a project's first pictures. */
  firstComponents: readonly FirstComponentLine[] | null
  /** The components with stories that the run took from an earlier one, by name. */
  notCaptured: { since: string; components: readonly ComponentLine[] } | null
  environmentChange: EnvironmentChange
}

/** Works out the facts while the stories pass by. A story in which nothing has changed has no line. */
export function gatherRunFacts({ onlyStories }: Pick<RunRecord, "onlyStories">) {
  const environment = countEnvironmentChange()
  const notCaptured = gatherNotCapturedComponents()
  let first: ReturnType<typeof gatherFirstComponents> | null = gatherFirstComponents()

  return {
    add(story: readonly StoryResult[], line: StoryLine | null) {
      environment.add({ results: story })
      notCaptured.add(story)

      // Most runs aren't the first one, and then their first story already says so.
      if (line && isFirstRun({ onlyStories, results: story })) {
        first?.add(
          line,
          story.some(({ outcome }) => outcome.status === "failed")
        )
      } else {
        first = null
      }
    },
    finish(): RunFacts {
      const { components, since } = notCaptured.finish()
      const firstComponents = first?.finish() ?? []

      return {
        firstComponents: firstComponents.length > 0 ? firstComponents : null,
        notCaptured: since === null ? null : { since, components },
        environmentChange: environment.finish()
      }
    }
  }
}
