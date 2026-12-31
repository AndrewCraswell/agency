import type { StoryResult, VisualResult } from "@better-apps/refracto/contracts/runRecord"
import { summarizeRun } from "@better-apps/refracto/engine/gate"
import { newStory } from "@better-apps/refracto/fixtures/newStories"
import { createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { sliceRun } from "@better-apps/refracto/slicedRun"
import { describe, expect, it, onTestFinished, vi } from "vite-plus/test"
import { printRun } from "./output.ts"

async function printed(results: readonly StoryResult[], branch = "main"): Promise<string> {
  const write = vi.spyOn(process.stdout, "write").mockClear().mockReturnValue(true)
  onTestFinished(() => write.mockRestore())
  const run = { ...createRun(results), branch }
  await printRun(sliceRun(run), summarizeRun(run), [])

  return write.mock.calls.map(([text]) => String(text)).join("")
}

function storyWith(name: string, visual: VisualResult): StoryResult {
  return createResult({
    name,
    outcome: { status: "captured", visual, accessibility: { status: "off" }, content: null }
  })
}

it("says how it knows that a story is unstable", async () => {
  const change = { status: "changed", image: "new", baseline: "old", comparison: { status: "unavailable" } } as const

  const output = await printed([
    storyWith("Now", { ...change, unstable: true }),
    storyWith("Before", { ...change, unstable: true, unstableInRun: "run-0" }),
    storyWith("Edited", { ...change, unstable: false })
  ])

  expect(output).toMatch(/Button \/ Now \(default\)\n.*\. Unstable: two captures of it disagreed\n/)
  expect(output).toMatch(
    /Button \/ Before \(default\)\n.*\. Unstable: two captures of it disagreed in an earlier run\n/
  )
  expect(output).toMatch(/Button \/ Edited \(default\)\n.*nothing to compare\n/)
})

it("says how to bring back an approved image that isn't on this machine", async () => {
  const change = { status: "changed", image: "new", baseline: "old", unstable: false } as const
  const missing = storyWith("Missing", { ...change, comparison: { status: "unavailable" as const } })
  const present = storyWith("Present", { ...change, comparison: { status: "same" as const } })
  const hint = "To get a missing approved image back, run Refracto on a version without the change, such as main."

  expect(await printed([missing, present])).toContain(hint)
  expect(await printed([present])).not.toContain(hint)
  // This browser can't draw the images of another one.
  expect(await printed([newStory("upgraded", { status: "unavailable" })])).not.toContain(hint)
})

it("lists an unstable new story even when there are too many new stories to list", async () => {
  const stable = Array.from({ length: 30 }, (_, index) => newStory(`story-${index}`))
  const unstable = storyWith("Focused", { status: "new", image: "ring", previous: null, unstable: true })
  const output = await printed([...stable, unstable])

  expect(output).toContain("Button / Focused (default)\n    Unstable: two captures of it disagreed\n")
  expect(output).toContain("And 11 more stories.")
})

it("lists what flaky stories did apart, and leaves nothing to do", async () => {
  const comparison = { status: "different", differentPixels: 4, totalPixels: 100, areas: [], diffImage: "d" } as const
  const visual = { status: "changed", image: "new", baseline: "old", unstable: false } as const
  const failed = { status: "failed", reason: "play", message: "No button.", image: null, content: null } as const

  const output = await printed([
    { ...storyWith("Clock", { ...visual, comparison: { ...comparison, sizeChanged: false } }), isFlaky: true },
    createResult({ name: "Menu", isFlaky: true, outcome: failed })
  ])

  expect(output).toMatch(
    /Flaky, so .*\n {2}Button \/ Clock \(default\)\n {4}4 pixels differ \(4\.0+%\)\n {2}Button \/ Menu \(default\)\n {4}No button\./
  )
  expect(output).toContain("2 results: 2 flaky.")
  expect(output).toContain("Nothing to review.")
  expect(output).not.toMatch(/Changed|Failed|--failures/)
})

describe("a story that fails", () => {
  const command = "refracto failures record --all"
  const failure = { reason: "play", message: "No button." } as const
  const failed = { status: "failed", ...failure, image: null, content: null } as const

  const known = createResult({
    name: "Old",
    baseline: { image: "old", violations: {}, failure },
    outcome: { ...failed, isKnown: true }
  })

  const fresh = createResult({ name: "Fresh", outcome: { ...failed, isKnown: false } })

  it("is listed and counted apart when it already fails on main", async () => {
    const output = await printed([known, fresh, createResult()], "cards")

    expect(output).toMatch(/Failed.*\n {2}Button \/ Fresh \(default\)\n {4}No button\./)
    expect(output).toMatch(/Already failing on main.*\n {2}Button \/ Old \(default\)\n {4}No button\./)
    expect(output).toContain("3 results: 1 unchanged, 1 failed, 1 already failing on main.")
    expect(output).not.toContain(command)
  })

  it("leaves nothing to do on a branch when all of them already fail on main", async () => {
    const output = await printed([known], "cards")

    expect(output).toContain("Nothing to review.")
    expect(output).not.toContain(command)
  })

  it("comes with the command that records it, only on main and only until it is recorded", async () => {
    expect(await printed([fresh])).toContain(command)
    expect(await printed([known])).not.toContain(command)
  })

  it("comes off the list with the same command once it no longer fails", async () => {
    const fixed = createResult({ baseline: { image: "old", violations: {}, failure } })

    expect(await printed([fixed])).toContain(command)
    expect(await printed([fixed], "cards")).not.toContain(command)
  })
})
