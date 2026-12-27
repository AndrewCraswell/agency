import { expect, it } from "vite-plus/test"
import type { ComponentSummary } from "../model.ts"
import { describeOwnProject } from "./describeOwnProject.ts"

function createComponent(kind: string, width: number): ComponentSummary {
  return {
    id: `${kind}-${width}`,
    name: `${kind} ${width}`,
    kind,
    owner: null,
    picture: { url: `/${kind}-${width}.png`, width, height: 100, scale: 1, background: "#fff" },
    storyCount: 1,
    issueCount: 0,
    hasFlakyStory: false,
    isInReview: false,
    changedAt: null
  }
}

it("counts the runs that wait for a review, and says when the newest of them started", () => {
  const { newestRun, waiting } = describeOwnProject(
    "Shop",
    [
      { outcome: "unchanged", startedAt: "2026-05-04T10:00:00Z" },
      { outcome: "review", startedAt: "2026-05-03T10:00:00Z" },
      { outcome: "approved", startedAt: "2026-05-02T10:00:00Z" },
      { outcome: "review", startedAt: "2026-05-01T10:00:00Z" }
    ],
    []
  )

  expect(newestRun).toEqual({ outcome: "unchanged", startedAt: "2026-05-04T10:00:00Z" })
  expect(waiting).toEqual({ count: 2, startedAt: "2026-05-03T10:00:00Z" })
})

it("finds the newest run, even when an older one still takes pictures", () => {
  const { newestRun } = describeOwnProject(
    "Shop",
    [
      { outcome: "capturing", startedAt: "2026-05-03T10:00:00Z" },
      { outcome: "approved", startedAt: "2026-05-04T10:00:00Z" }
    ],
    []
  )

  expect(newestRun?.outcome).toBe("approved")
})

it("has no run, no review, and no picture before the first run", () => {
  expect(describeOwnProject("Shop", [], [])).toMatchObject({ newestRun: null, waiting: null, pictures: [] })
})

it("shows the largest picture of three kinds of components", () => {
  const { pictures } = describeOwnProject(
    "Shop",
    [],
    [
      createComponent("Actions", 200),
      createComponent("Overlays", 500),
      createComponent("Overlays", 400),
      createComponent("Inputs", 300),
      createComponent("Feedback", 100)
    ]
  )

  expect(pictures.map(({ url }) => url)).toEqual(["/Overlays-500.png", "/Inputs-300.png", "/Actions-200.png"])
})
