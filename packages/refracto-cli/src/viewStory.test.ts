import type { StoryResult } from "@better-apps/refracto/contracts/runRecord"
import { newStory } from "@better-apps/refracto/fixtures/newStories"
import { contrast, createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { expect, it } from "vite-plus/test"
import { viewStory } from "./viewStory.ts"

const options = {
  places: { blobs: { name: "nothing", read: async () => null, write: async () => undefined }, folder: "pictures" },
  now: new Date("2026-01-01T02:00:00.000Z")
}

function changedIn(mode: string, differentPixels: number): StoryResult {
  return createResult({
    key: `button/${mode}`,
    storyId: "button",
    mode,
    outcome: {
      status: "captured",
      content: null,
      visual: {
        status: "changed",
        image: `image-in-${mode}`,
        baseline: "old",
        comparison: {
          status: "different",
          differentPixels,
          totalPixels: 100,
          sizeChanged: false,
          areas: [
            [0, 0, 5, 5],
            [10, 10, 50, 20]
          ],
          diffImage: "diff"
        },
        unstable: false
      },
      accessibility: { status: "off" }
    }
  })
}

function failedIn(mode: string, message: string, { isKnown = false, received = "Open" } = {}): StoryResult {
  return createResult({
    key: `button/${mode}`,
    storyId: "button",
    mode,
    hasTest: true,
    outcome: {
      status: "failed",
      reason: "play",
      message,
      isKnown,
      image: null,
      content: null,
      test: {
        durationMs: 20,
        renderMs: 10,
        steps: [
          { name: "Open the menu", status: "passed", durationMs: 5 },
          { name: "Choose an item", status: "failed", durationMs: 5 }
        ],
        failure: { error: "AssertionError", expected: "Saved", received, stack: [], line: 42 }
      }
    }
  })
}

it("shows the mode that changed the most, and its largest area first", async () => {
  const run = createRun([changedIn("light", 2), changedIn("dark", 9), createResult()])

  expect(await viewStory(run, "button", options)).toMatchObject({
    age: "2 hours ago",
    states: ["changed"],
    modes: [
      { mode: "light", isShown: false, share: 0.02 },
      { mode: "dark", isShown: true, share: 0.09 }
    ],
    areas: [
      [10, 10, 50, 20],
      [0, 0, 5, 5]
    ],
    toDecide: { image: true, violations: false },
    wasChecked: false,
    needsFix: false,
    canOpen: true
  })
})

it("is only about the mode in the name, and still lists the others", async () => {
  const run = createRun([changedIn("light", 2), createResult({ key: "button/dark", storyId: "button", mode: "dark" })])

  expect(await viewStory(run, "button/dark", options)).toMatchObject({
    name: "button/dark",
    states: ["unchanged"],
    modes: [
      { mode: "light", isShown: false },
      { mode: "dark", isShown: true }
    ],
    toDecide: { image: false },
    wasChecked: true
  })
})

it("says once why a test failed, with only what its message leaves out", async () => {
  const message = "The menu says Open.\n\nIgnored nodes: comments, script, style"
  const run = createRun([failedIn("light", message), failedIn("dark", message), changedIn("phone", 1)])
  const { needsFix, problems } = await viewStory(run, "button", options)

  expect(needsFix).toBe(true)
  expect(problems).toEqual([
    {
      title: "Test failed",
      message: ["The menu says Open."],
      place: "src/Button.stories.tsx:42",
      facts: [
        { label: "Step", value: "Choose an item" },
        { label: "Expected", value: "Saved" }
      ],
      modes: ["light", "dark"]
    }
  ])
})

it("keeps the reasons apart when two modes fail in the same place with other values", async () => {
  const message = "expect(received).toBe(expected)\n\nExpected and received are below."
  const run = createRun([failedIn("light", message), failedIn("dark", message, { received: "Closed" })])
  const { problems } = await viewStory(run, "button", options)

  expect(problems.map(({ facts, modes }) => [modes, facts.at(-1)])).toEqual([
    [["light"], { label: "Received", value: "Open" }],
    [["dark"], { label: "Received", value: "Closed" }]
  ])
})

it("has a page for a story that already fails on main", async () => {
  const run = createRun([failedIn("light", "The menu says Open.", { isKnown: true })])

  expect(await viewStory(run, "button", options)).toMatchObject({ needsFix: false, canOpen: true })
})

it("asks for nothing after a decision, and counts what is ignored", async () => {
  const decided: StoryResult = { ...newStory("button"), decisions: { image: "accepted", violations: "accepted" } }

  expect(await viewStory(createRun([decided]), "button", options)).toMatchObject({
    issues: [],
    ignoredIssues: 1,
    note: null,
    toDecide: { image: false, violations: false },
    needsFix: false
  })
})

it("lists open issues, and has no page for a run of only a few stories", async () => {
  const run = { ...createRun([newStory("button")]), onlyStories: ["button"] }

  expect(await viewStory(run, "button", options)).toMatchObject({
    issues: [{ rule: contrast.rule }],
    hasNewIssues: true,
    toDecide: { image: true, violations: true },
    canOpen: false
  })
})
