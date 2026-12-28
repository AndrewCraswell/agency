import { describe, expect, it } from "vite-plus/test"
import {
  BUILDING_STORYBOOK,
  PULL_REQUEST,
  takingPictures,
  WAITING_FOR_GITHUB
} from "../../../../../demo/demoFirstRun.ts"
import { describeSteps, needOf } from "./FirstRunPage.utils.ts"

const failed = { kind: "storybookFailed", afterSeconds: 72, log: [], logUrl: "", fix: null } as const

describe("the steps of a first run", () => {
  it("say what is done, and what isn't yet", () => {
    expect(describeSteps(takingPictures(10))).toEqual([
      { step: "pullRequest", state: "done", detail: "Add Refracto #412" },
      { step: "storybook", state: "done", detail: "48 seconds" },
      { step: "stories", state: "done", detail: "In 46 components" },
      { step: "pictures", state: "now", detail: null }
    ])
    expect(describeSteps(WAITING_FOR_GITHUB).map(({ state }) => state)).toEqual([
      "now",
      "waiting",
      "waiting",
      "waiting"
    ])
    expect(describeSteps({ ...takingPictures(318), step: null }).every(({ state }) => state === "done")).toBe(true)
  })

  it("have the pull request behind them once it is open, also while nothing runs yet", () => {
    expect(describeSteps({ ...WAITING_FOR_GITHUB, pullRequest: PULL_REQUEST }).slice(0, 2)).toEqual([
      { step: "pullRequest", state: "done", detail: "Add Refracto #412" },
      { step: "storybook", state: "now", detail: null }
    ])
  })

  it("leave out what nobody knows", () => {
    const run = { ...WAITING_FOR_GITHUB, step: "pictures" } as const

    expect(describeSteps(run).every(({ detail }) => detail === null)).toBe(true)
  })

  it("say where it stopped", () => {
    expect(describeSteps({ ...BUILDING_STORYBOOK, problem: failed })[1]).toEqual({
      step: "storybook",
      state: "failed",
      detail: "Stopped after 1 min 12 s"
    })
  })
})

it("only asks for a fix when waiting doesn't help", () => {
  expect(needOf({ problem: null })).toBe("setup")
  expect(needOf({ problem: { kind: "queued", minutesLeft: 2 } })).toBe("setup")
  expect(needOf({ problem: failed })).toBe("fix")
})
