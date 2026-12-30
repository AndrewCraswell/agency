import { expect, it } from "vite-plus/test"
import type { ComponentSummary, RunOutcome } from "../model.ts"
import { choosePictures, describeOwnProject, type OwnProject } from "./describeOwnProject.ts"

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

type Run = OwnProject["runs"][number]

const run = (outcome: RunOutcome, startedAt: string, branch: string = outcome): Run => ({
  id: `${branch} ${startedAt}`,
  branch,
  outcome,
  startedAt
})

const describe = (project: Partial<OwnProject>) =>
  describeOwnProject({ name: "Shop", storyCount: 12, runs: [], pictures: [], ...project })

it("counts the runs that wait for a review, and says when the newest of them started", () => {
  const { newestRun, waiting, storyCount } = describe({
    runs: [
      run("unchanged", "2026-05-04"),
      run("review", "2026-05-03", "cards"),
      run("approved", "2026-05-02"),
      run("review", "2026-05-01", "tabs")
    ]
  })

  expect(newestRun).toEqual({ outcome: "unchanged", startedAt: "2026-05-04" })
  expect(waiting).toEqual({ count: 2, startedAt: "2026-05-03" })
  expect(storyCount).toBe(12)
})

it("doesn’t wait for a run that a newer one replaced", () => {
  const runs = [run("rejected", "2026-05-02", "cards"), run("replaced", "2026-05-01", "cards")]

  expect(describe({ runs })).toMatchObject({ newestRun: { outcome: "rejected" }, waiting: null })
})

it.each(["capturing", "failed"] as const)("leaves out a run that is %s, because it has no results", (outcome) => {
  const runs = [run(outcome, "2026-05-04"), run("approved", "2026-05-03")]

  expect(describe({ runs }).newestRun).toEqual({ outcome: "approved", startedAt: "2026-05-03" })
})

it("has no run, no review, no stories, and no picture before the first results", () => {
  expect(describe({ runs: [run("capturing", "2026-05-04")] })).toMatchObject({
    newestRun: null,
    waiting: null,
    storyCount: null,
    pictures: []
  })
})

it("shows the largest picture of three kinds of components", () => {
  const { add, finish } = choosePictures()

  const components = [
    createComponent("Actions", 200),
    createComponent("Overlays", 500),
    createComponent("Overlays", 400),
    createComponent("Inputs", 300),
    createComponent("Feedback", 100)
  ]

  components.forEach(add)

  expect(finish().map(({ url }) => url)).toEqual(["/Overlays-500.png", "/Inputs-300.png", "/Actions-200.png"])
})
