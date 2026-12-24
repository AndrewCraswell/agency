import { expect, it } from "vitest"
import type { FailureReason } from "../../contracts/runRecord.ts"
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
