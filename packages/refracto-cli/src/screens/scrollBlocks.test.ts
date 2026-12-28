import { expect, it } from "vite-plus/test"
import { scrollBlocks, type ShownBlocks } from "./scrollBlocks.ts"

const blocks = [["a1", "a2"], ["b1", "b2", "b3", "b4", "b5"], ["c1"]]

it("shows every line on the way down, and the same places on the way up", () => {
  const down: (string | null)[][] = []
  let first: number | null = 0
  let last = 0

  while (first !== null) {
    const shown: ShownBlocks<string> = scrollBlocks(blocks, first, 3)
    down.push([...shown.lines])
    last = first
    first = shown.down
  }

  expect(down).toEqual([["a1", "a2"], ["b1", "b2", "b3"], ["b4", "b5"], ["c1"]])

  const up: (string | null)[] = []
  first = last

  while (first !== null) {
    const shown: ShownBlocks<string> = scrollBlocks(blocks, first, 3)
    up.push(shown.lines[0]!)
    first = shown.up
  }

  expect(up).toEqual(["c1", "b3", "b1", "a1"])
})

it("counts only whole blocks that are out of sight", () => {
  expect(scrollBlocks(blocks, 3, 3)).toMatchObject({ before: 1, after: 1 })
  expect(scrollBlocks(blocks, 0, 20)).toMatchObject({ before: 0, after: 0, up: null, down: null })
})

it("still shows something when the window became wider, and there are fewer lines", () => {
  expect(scrollBlocks(blocks, 99, 3).lines).toEqual(["c1"])
})
