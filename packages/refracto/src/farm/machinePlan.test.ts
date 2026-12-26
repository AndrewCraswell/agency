import { expect, it } from "vite-plus/test"
import { countMachines, countMissing } from "./machinePlan.ts"

it.each([
  ["adds machines while there is time", { workMs: 100_000, withinMs: 20_000 }, 5],
  [
    "still adds machines to a run that is late, because it would take minutes otherwise",
    { workMs: 400_000, withinMs: -5000 },
    51
  ],
  ["adds none when the ones that are there soon finish a late run", { workMs: 20_000, withinMs: -5000 }, 0]
])("%s", (_name, load, missing) => {
  expect(countMissing({ ...load, pages: 2 }, 1)).toBe(missing)
})

it("plans with less time for a project whose pages start slowly, but not with next to nothing", () => {
  const load = { workMs: 340_000, pages: 2, withinMs: 25_000 }

  expect([0, 10_000, 60_000].map((startMs) => countMachines({ ...load, startMs }))).toEqual([10, 16, 23])
})
