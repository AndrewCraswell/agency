import { describe, expect, it } from "vite-plus/test"
import type { AccessibilityResult, FailureReason, RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { TestRecord } from "../../contracts/testRecord.ts"
import { sliceByStory } from "../../fixtures/memoryRecords.ts"
import { newStory, unstable } from "../../fixtures/newStories.ts"
import { createResult, createRun } from "../../fixtures/results.ts"
import { describeChange, showRun } from "./describeChanges.ts"

const show = (run: RunRecord) => showRun(sliceByStory(run))

async function describeFailed(reason: FailureReason) {
  const message = "First line\n    at Button.tsx:4"

  const failed = createResult({
    hasTest: true,
    outcome: { status: "failed", reason, message, image: null, content: null }
  })

  return describeChange(show(createRun([failed])), [failed], async () => null)
}

it("doesn’t count a story that crashed while rendering as a failed test", async () => {
  expect(await describeFailed("render")).toMatchObject({
    failure: { label: "Didn’t render", details: "First line\n    at Button.tsx:4" },
    shots: [{ test: null }]
  })
})

it("counts a failed interaction test, and doesn’t blame the story", async () => {
  expect(await describeFailed("play")).toMatchObject({
    failure: null,
    shots: [{ test: { hasFailed: true } }]
  })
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
    (await describeChange(show(createRun([result])), [result], async () => null)).shots[0]?.test

  it("come with the time to render, and what the failed one expected", async () => {
    expect(await describeTestOf(failed({ renderMs: 12, durationMs: 40, steps, leftOut: 3, failure }))).toEqual({
      hasFailed: true,
      message: { title: "The interaction test failed", details: "No" },
      details: {
        steps: [
          { label: "Open the dialog", status: "failed", durationMs: 40, depth: 0 },
          { label: "Click “Submit form”", status: "passed", durationMs: 34, depth: 1 },
          { label: "Expect “Success”", status: "failed", durationMs: 5, depth: 1 },
          { label: "Reset the form", status: "skipped", durationMs: null, depth: 0 }
        ],
        durationMs: 52,
        renderMs: 12,
        leftOutCount: 3,
        failure: { ...failure, file: "src/Button.stories.tsx" }
      }
    })
  })

  it("are unknown in a run that doesn’t have them", async () => {
    expect(await describeTestOf(failed())).toMatchObject({ hasFailed: true, details: null })
    expect(await describeTestOf(createResult({ hasTest: true }))).toMatchObject({ hasFailed: false, details: null })
  })

  it("show an error from the code between them, before those that never ran", async () => {
    const [, passed, , skipped] = steps
    const test = await describeTestOf(failed({ renderMs: 1, durationMs: 2, steps: [passed, skipped], failure }))

    expect(test?.details?.steps.map(({ label, status }) => [label, status])).toEqual([
      ["Click “Submit form”", "passed"],
      ["Error outside a step", "failed"],
      ["Reset the form", "skipped"]
    ])
  })

  it("say where a story ran out of time, without a second message", async () => {
    const result = createResult({
      hasTest: true,
      outcome: {
        status: "failed",
        reason: "timeout",
        message: "It wasn’t ready after 30 seconds.",
        image: null,
        content: null,
        test: { renderMs: 1, durationMs: 2, steps }
      }
    })

    const change = await describeChange(show(createRun([result])), [result], async () => null)

    expect(change).toMatchObject({
      failure: { label: "Took too long" },
      shots: [{ test: { hasFailed: true, message: null, details: { failure: null } } }]
    })
  })

  it("are those of each mode", async () => {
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

    const results = [failed({ renderMs: 1, durationMs: 2, steps, failure }), other, createResult()]
    const { shots } = await describeChange(show(createRun(results)), results, async () => null)

    expect(shots).toMatchObject([
      { test: { hasFailed: true } },
      { test: { hasFailed: false, details: { steps: [{ label: "Click “Submit form”" }], failure: null } } },
      { test: null }
    ])
  })
})

describe("the accessibility check of a mode", () => {
  const inMode = (mode: string, accessibility: AccessibilityResult) =>
    createResult({
      mode,
      outcome: {
        status: "captured",
        visual: { status: "new", image: "a", previous: null },
        accessibility,
        content: null
      }
    })

  const checked = { status: "checked", reused: false, strict: false, violations: [] } as const

  const describeShotsOf = async (results: StoryResult[], others: StoryResult[] = []) =>
    (await describeChange(show(createRun([...results, ...others])), results, async () => null)).shots

  it("says which rules passed, or that nobody knows", async () => {
    const results = [inMode("light", { ...checked, passes: { "button-name": 2 } }), inMode("dark", checked)]

    expect(await describeShotsOf(results)).toMatchObject([
      { passedRules: { "button-name": 2 }, checkOffBy: null },
      { passedRules: null, checkOffBy: null }
    ])
  })

  it("is off because of the story only when other stories were checked in that mode", async () => {
    const results = [inMode("light", { status: "off" }), inMode("dark", { status: "off" })]
    const others = [inMode("light", checked), inMode("dark", { status: "off" })]

    expect(await describeShotsOf(results, others)).toMatchObject([{ checkOffBy: "story" }, { checkOffBy: "unknown" }])
  })

  it("doesn't blame the project when every story can have turned its own check off", async () => {
    const story = inMode("light", { status: "off" })

    expect(await describeShotsOf([story])).toMatchObject([{ checkOffBy: "unknown" }])
    expect(await describeShotsOf([story], [{ ...story, storyId: "other" }])).toMatchObject([{ checkOffBy: "unknown" }])
  })

  it("looks through the run only once, however many stories turned their check off", async () => {
    const stories = Array.from({ length: 50 }, () => inMode("light", { status: "off" }))
    let looks = 0

    const watched = {
      ...inMode("light", checked),
      get outcome() {
        looks += 1

        return inMode("light", checked).outcome
      }
    }

    const run = show(createRun([...stories, watched]))
    const changes = await Promise.all(stories.map((story) => describeChange(run, [story], async () => null)))

    expect(changes.every(({ shots }) => shots[0]?.checkOffBy === "story")).toBe(true)
    expect(looks).toBeLessThan(stories.length)
  })
})

it("warns about a new story only when its two captures disagreed", async () => {
  const steady = newStory("steady")
  const moving = unstable(newStory("moving"))
  const run = show(createRun([steady, moving]))

  expect(await describeChange(run, [steady], async () => null)).toMatchObject({ isUnstable: false })
  expect(await describeChange(run, [moving], async () => null)).toMatchObject({ isUnstable: true })
})

it("shows what a story looked like when it failed, cut down to what it draws", async () => {
  const failure = createResult({
    outcome: { status: "failed", reason: "play", message: "No button.", image: "failed", content: [0, 0, 400, 300] }
  })

  const change = await describeChange(show(createRun([failure])), [failure], async (hash) => ({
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
