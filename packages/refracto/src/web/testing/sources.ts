import type { AccessibilityOverview, Change } from "../../review/model.ts"
import type { ReviewSource } from "../../review/source.ts"

const COPIES = 5

type SourceChange = (demo: ReviewSource) => Partial<ReviewSource>

/** Never answers, so that a page stays in its loading state. */
export function neverAnswers(): Promise<never> {
  return new Promise(() => undefined)
}

export async function failsToAnswer(): Promise<never> {
  throw new Error("Refracto isn’t answering.")
}

/** Adds copies of the reviews that wait for this person, for someone who comes back from a long holiday. */
export const withManyWaiting: SourceChange = (demo) => ({
  async listRuns() {
    const [runs, { me }] = await Promise.all([demo.listRuns(), demo.loadProject()])
    const waiting = runs.filter(({ outcome, reviewer }) => outcome === "review" && reviewer?.id === me.id)
    const copies = Array.from({ length: COPIES }, (_, index) =>
      waiting.map((run) => ({ ...run, id: `${run.id}-${index + 1}` }))
    )

    return [...runs, ...copies.flat()]
  }
})

/** Takes away the approved picture of the primary button, and lets the vertical tabs crash. */
export const withBlockedStories: SourceChange = (demo) => ({
  async loadRun(id) {
    const run = await demo.loadRun(id)

    return run && { ...run, changes: run.changes.map(blockStory) }
  }
})

function blockStory(change: Change): Change {
  switch (change.id) {
    case "button--primary":
      return {
        ...change,
        isUncompared: true,
        shots: change.shots.map((shot) => ({
          ...shot,
          before: null,
          isBeforeMissing: true,
          percent: null,
          areas: [],
          styles: null
        }))
      }
    case "tabs--vertical":
      return {
        ...change,
        test: null,
        failure: {
          label: "Didn’t render",
          title: "The story didn’t render",
          details:
            "TypeError: Cannot read properties of undefined (reading 'tabs')\n    at Tabs (src/components/Tabs.tsx:18:24)"
        },
        shots: change.shots.map((shot) => ({
          ...shot,
          after: null,
          percent: null,
          areas: [],
          styles: null,
          hasFailed: true
        }))
      }
    default:
      return change
  }
}

/** Adds a dialog to every run whose test already fails on the main branch. */
export const withKnownFailure: SourceChange = (demo) => ({
  async loadRun(id) {
    const [run, other] = await Promise.all([demo.loadRun(id), demo.loadRun("1042")])
    const failed = other?.changes.filter((change) => change.id === "dialog--default") ?? []
    const known = failed.map((change) => ({ ...change, issues: [], failsOnMain: true, needsDecision: false }))

    return run && { ...run, changes: [...run.changes, ...known] }
  }
})

/** Submits a review for every run that waits for one. */
export const withNothingWaiting: SourceChange = (demo) => ({
  listRuns: async () =>
    (await demo.listRuns()).map((run) => (run.outcome === "review" ? { ...run, outcome: "approved" as const } : run))
})

/** Replaces one change in every run. */
export function withChange(id: string, edit: (change: Change) => Partial<Change>): SourceChange {
  return (demo) => ({
    async loadRun(runId) {
      const run = await demo.loadRun(runId)

      return (
        run && {
          ...run,
          changes: run.changes.map((change) => (change.id === id ? { ...change, ...edit(change) } : change))
        }
      )
    }
  })
}

/** Replaces part of what the accessibility page shows. */
export function withAccessibility(
  edit: (overview: AccessibilityOverview) => Partial<AccessibilityOverview>
): SourceChange {
  return (demo) => ({
    async loadAccessibility() {
      const overview = await demo.loadAccessibility()

      return { ...overview, ...edit(overview) }
    }
  })
}

/** Has checked the main branch in one week so far. */
export const withOneWeek = withAccessibility(({ openByWeek }) => ({ openByWeek: openByWeek.slice(-1) }))
