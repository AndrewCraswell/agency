import { describe, expect, it } from "vite-plus/test"
import type { FailureReason, StoryResult } from "../../contracts/runRecord.ts"
import type { TestRecord } from "../../contracts/testRecord.ts"
import { createResult, createRun } from "../../fixtures/results.ts"
import { newStory, unstable } from "../../fixtures/runProject.ts"
import { describeChange } from "./describeChanges.ts"

async function describeFailed(reason: FailureReason) {
  const message = "First line\n    at Button.tsx:4"

  const failed = createResult({
    hasTest: true,
    outcome: { status: "failed", reason, message, image: null, content: null }
  })

  return describeChange(createRun([failed]), [failed], async () => null)
}

it("doesn’t count a story that crashed while rendering as a failed test", async () => {
  expect(await describeFailed("render")).toMatchObject({
    failure: { label: "Didn’t render", details: "First line\n    at Button.tsx:4" },
    test: null
  })
})

it("counts a failed interaction test, and doesn’t blame the story", async () => {
  expect(await describeFailed("play")).toMatchObject({ failure: null, test: { hasFailed: true } })
})

describe("the steps of an interaction test", () => {
  const steps = [
    { name: "Open the dialog", status: "failed", durationMs: 40 },
    { name: "Click “Submit form”", depth: 1, status: "passed", durationMs: 34 },
    { name: "Expect “Success”", depth: 1, status: "failed", durationMs: 5 },
    { name: "Reset the form", status: "skipped", durationMs: null }
  ] as const

  const failure = {
    error: "AssertionError",
    expected: "Success",
    received: "Submit form?",
    stack: ["at play (src/Button.stories.tsx:42)"],
    line: 42
  }

  const failed = (test?: TestRecord) =>
    createResult({
      hasTest: true,
      outcome: { status: "failed", reason: "play", message: "No", image: null, content: null, test }
    })

  const describeTestOf = async (result: StoryResult) =>
    (await describeChange(createRun([result]), [result], async () => null)).test

  it("start with the render", async () => {
    expect(await describeTestOf(failed({ renderMs: 12, durationMs: 40, steps, leftOut: 3, failure }))).toEqual({
      hasFailed: true,
      steps: [],
      message: { title: "The interaction test failed", details: "No" },
      details: {
        steps: [
          { label: "Render", status: "passed", durationMs: 12, depth: 0 },
          { label: "Open the dialog", status: "failed", durationMs: 40, depth: 0 },
          { label: "Click “Submit form”", status: "passed", durationMs: 34, depth: 1 },
          { label: "Expect “Success”", status: "failed", durationMs: 5, depth: 1 },
          { label: "Reset the form", status: "skipped", durationMs: null, depth: 0 }
        ],
        durationMs: 52,
        leftOutCount: 3,
        failure: { ...failure, file: "src/Button.stories.tsx" }
      }
    })
  })

  it("are unknown in a run that doesn’t have them", async () => {
    expect(await describeTestOf(failed())).toMatchObject({ hasFailed: true, details: null })
    expect(await describeTestOf(createResult({ hasTest: true }))).toMatchObject({ hasFailed: false, details: null })
  })

  it("come from the first mode that has them when the test passed", async () => {
    const [, passed] = steps

    const other = createResult({
      hasTest: true,
      outcome: {
        status: "captured",
        visual: { status: "new", image: "a", previous: null },
        accessibility: { status: "off" },
        content: null,
        test: { renderMs: 1, durationMs: 2, steps: [passed] }
      }
    })

    const results = [createResult({ hasTest: true }), other]
    const { test } = await describeChange(createRun(results), results, async () => null)

    expect(test).toMatchObject({
      hasFailed: false,
      details: { steps: [{ label: "Render" }, { label: "Click “Submit form”" }], failure: null }
    })
  })
})

it("warns about a new story only when its two captures disagreed", async () => {
  const steady = newStory("steady")
  const moving = unstable(newStory("moving"))
  const run = createRun([steady, moving])

  expect(await describeChange(run, [steady], async () => null)).toMatchObject({ isUnstable: false })
  expect(await describeChange(run, [moving], async () => null)).toMatchObject({ isUnstable: true })
})

it("shows what a story looked like when it failed, cut down to what it draws", async () => {
  const failure = createResult({
    outcome: { status: "failed", reason: "play", message: "No button.", image: "failed", content: [0, 0, 400, 300] }
  })

  const change = await describeChange(createRun([failure]), [failure], async (hash) => ({
    url: hash,
    width: 1280,
    height: 800,
    scale: 1,
    background: "#fff"
  }))

  expect(change.shots).toMatchObject([
    { before: { url: "old" }, after: { url: "failed", content: [0, 0, 448, 348] }, areas: [], percent: null }
  ])
})
