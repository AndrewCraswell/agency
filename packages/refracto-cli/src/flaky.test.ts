import { createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { expect, it } from "vite-plus/test"
import { describeMark, findUnmarked } from "./flaky.ts"

it("finds the stories that a mark would change", () => {
  const run = createRun([
    createResult({ key: "a/light", storyId: "a", isFlaky: true }),
    createResult({ key: "a/dark", storyId: "a" }),
    createResult({ key: "b/light", storyId: "b", isFlaky: true })
  ])

  expect(findUnmarked(run, ["a", "b"], true)).toEqual(["a"])
  expect(findUnmarked(run, ["b"], false)).toEqual(["b"])
})

it("says what happened", () => {
  expect(describeMark(1, true)).toBe("Marked 1 story as flaky")
  expect(describeMark(2, false)).toBe("Took the flaky mark off 2 stories")
})
