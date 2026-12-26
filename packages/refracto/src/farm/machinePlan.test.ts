import { expect, it } from "vite-plus/test"
import { countMachines, countMissing, takeSpread } from "./machinePlan.ts"

const READY_MS = 5000

it.each([
  ["adds machines while there is time", { workMs: 100_000, withinMs: 20_000 }, 4],
  [
    "still adds machines to a run that is late, because it would take minutes otherwise",
    { workMs: 400_000, withinMs: -5000 },
    104
  ],
  ["adds none when the ones that are there soon finish a late run", { workMs: 5000, withinMs: -5000 }, 0]
])("%s", (_name, load, missing) => {
  expect(countMissing({ ...load, pages: 2 }, { running: 2, starting: [], starts: [] }, READY_MS)).toBe(missing)
})

it("counts on machines that are still on their way", () => {
  const load = { workMs: 200_000, withinMs: 25_000, pages: 2 }

  const missingWith = (forMs: number) =>
    countMissing(load, { running: 0, starting: [{ pages: 8, forMs }], starts: [2000] }, READY_MS)

  expect([missingWith(2000), missingWith(0), missingWith(-10_000)]).toEqual([2, 3, 5])
})

it("plans with less time for a project whose pages start slowly", () => {
  const load = { workMs: 340_000, pages: 2, withinMs: 25_000 }

  expect([[0], [10_000], [5000, 15_000]].map((starts) => countMachines({ ...load, starts }))).toEqual([10, 16, 16])
})

it("gives a run more time than it should have when its machines would do little else than start", () => {
  const load = { workMs: 340_000, pages: 2, withinMs: 25_000 }

  expect([20_000, 60_000].map((start) => countMachines({ ...load, starts: [start] }))).toEqual([46, 8])
})

it("describes many values with a few", () => {
  const values = Array.from({ length: 900 }, (_value, index) => 900 - index)

  expect(takeSpread(values)).toEqual([51, 151, 251, 351, 451, 551, 651, 751, 851])
  expect(takeSpread([3, 1, 2])).toEqual([1, 2, 3])
})
