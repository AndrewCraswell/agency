import type { Issue } from "../../review/model.ts"
import type { ReviewSource } from "../../review/source.ts"

/** Adds an issue to some of the first pictures that a project has. */
export const withStartingIssues = (demo: ReviewSource): Partial<ReviewSource> => ({
  async loadRun(id) {
    const run = await demo.loadRun(id)

    return (
      run && {
        ...run,
        changes: run.changes.map((change) =>
          change.title === "Badge"
            ? { ...change, issues: [describeIssue(change.shots.map((shot) => shot.id))] }
            : change
        )
      }
    )
  }
})

function describeIssue(shotIds: readonly string[]): Issue {
  return {
    id: "color-contrast",
    number: 1,
    title: "Text is hard to read",
    rule: "color-contrast",
    level: "Serious",
    element: "span",
    standard: { criterion: "1.4.3", level: "AA" },
    helpUrl: null,
    advice: "Use a darker color.",
    states: Object.fromEntries(shotIds.map((id) => [id, "new" as const])),
    reasons: {},
    canAccept: true,
    boxes: {}
  }
}
