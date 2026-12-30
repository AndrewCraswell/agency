import { describe, expect, it } from "vite-plus/test"
import type { RunRecord } from "../contracts/runRecord.ts"
import { joinInMemory } from "../fixtures/parts.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { divideRun, takePart } from "./runParts.ts"

const resultFor = (storyId: string) => createResult({ key: `${storyId}/default`, storyId })

function createPart(index: number, count: number, changes: Partial<RunRecord> = {}, plannedKeys: string[] = []) {
  return { part: { index, count }, plannedKeys, run: { ...createRun([]), ...changes }, captures: null }
}

it.each([
  [0, 1],
  [400, 1],
  [401, 3],
  [1200, 8],
  [100_000, 16]
])("divides %i captures between %i machines", (captures, machines) => {
  const parts = divideRun(captures)

  expect(parts.map(({ index }) => index)).toEqual(Array.from({ length: machines }, (_value, position) => position + 1))
  expect(parts.every(({ count }) => count === machines)).toBe(true)
})

it("gives every item to exactly one part", () => {
  const parts = [1, 2, 3].map((index) => takePart(["a", "b", "c", "d"], { index, count: 3 }))

  expect(parts).toEqual([["a", "d"], ["b"], ["c"]])
})

describe("joinParts", () => {
  const plan = (...stories: string[]) => stories.map((story) => `${story}/default`)

  it("makes the run that one machine would have made", async () => {
    const early = {
      id: "early",
      startedAt: "2026-01-01T00:00:00.000Z",
      captureMs: 2000,
      workers: 4,
      externalHosts: ["b.example", "a.example"],
      passedRules: { label: { help: "Labels", tags: ["wcag2a"] }, list: { help: "Lists", tags: [] } },
      results: [resultFor("b"), resultFor("d")]
    }

    const late = {
      id: "late",
      startedAt: "2026-01-01T00:00:03.000Z",
      captureMs: 1500,
      workers: 2,
      externalHosts: ["a.example"],
      passedRules: { label: { help: "Labels", tags: ["wcag2a"] }, tabindex: { help: "Order", tags: [] } },
      results: [resultFor("a"), resultFor("c")]
    }

    const joined = await joinInMemory([
      createPart(2, 2, early, plan("a", "b", "c", "d")),
      createPart(1, 2, late, plan("a", "b", "c", "d"))
    ])

    expect(joined).toMatchObject({
      id: "early",
      startedAt: "2026-01-01T00:00:00.000Z",
      captureMs: 4500,
      workers: 6,
      externalHosts: ["a.example", "b.example"]
    })
    expect(joined.results.map(({ storyId }) => storyId)).toEqual(["a", "b", "c", "d"])
    expect(Object.keys(joined.passedRules ?? {}).toSorted()).toEqual(["label", "list", "tabindex"])
  })

  it.each([
    ["no parts", [], "no parts"],
    ["a missing part", [createPart(1, 4), createPart(3, 4)], "missing: 2, 4"],
    ["parts of another commit", [createPart(1, 2), createPart(2, 2, { commit: "old" })], "different runs"],
    ["parts of another split", [createPart(1, 2), createPart(2, 3)], "different runs"],
    [
      "machines that draw differently",
      [createPart(1, 2), createPart(2, 2, { environment: { ...createRun([]).environment, id: "windows-b" } })],
      "Part 1 ran on windows-a, and part 2 on windows-b"
    ],
    [
      "machines that missed a story, because their Storybooks list different ones",
      [
        createPart(1, 2, { results: [resultFor("a"), resultFor("c")] }, plan("a", "b", "c", "d")),
        createPart(2, 2, { results: [resultFor("b")] }, plan("a", "b", "c"))
      ],
      "didn't capture the same Storybook"
    ],
    [
      "machines that captured a story twice",
      [
        createPart(1, 2, { results: [resultFor("a")] }, plan("a", "b")),
        createPart(2, 2, { results: [resultFor("a")] }, plan("b", "a"))
      ],
      "didn't capture the same Storybook"
    ],
    [
      "a machine whose results aren't in order",
      [createPart(1, 1, { results: [resultFor("b"), resultFor("a")] }, plan("a", "b"))],
      "didn't capture the same Storybook"
    ]
  ])("refuses %s", async (_name, parts, message) => {
    await expect(joinInMemory(parts)).rejects.toThrow(message)
  })
})
