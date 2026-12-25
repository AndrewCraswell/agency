import { expect, it } from "vite-plus/test"
import type { Box } from "../contracts/runRecord.ts"
import { limitAreas, MOST_IGNORED_AREAS, tidyAreas } from "./ignoredAreas.ts"

it("rounds areas outward to whole pixels, so that no edge of an element is left over", () => {
  expect(tidyAreas([[10.4, 20.6, 30.2, 5]])).toEqual([[10, 20, 31, 6]])
})

it("leaves out areas inside another one, and lists the rest from top to bottom", () => {
  expect(
    tidyAreas([
      [0, 50, 10, 10],
      [5, 5, 10, 10],
      [0, 0, 100, 40],
      [0, 50, 10, 10],
      [95, 0, 10, 40]
    ])
  ).toEqual([
    [0, 0, 100, 40],
    [95, 0, 10, 40],
    [0, 50, 10, 10]
  ])
})

it("joins close areas when there are too many to save, and still covers all of them", () => {
  const areas = Array.from({ length: 1000 }, (_, index): Box => [
    (index % 10) * 100,
    Math.floor(index / 10) * 40,
    60,
    20
  ])

  const limited = limitAreas(areas)

  const covers = ([left, top, width, height]: Box, [x, y, w, h]: Box) =>
    x >= left && y >= top && x + w <= left + width && y + h <= top + height

  expect(limited.length).toBeLessThanOrEqual(MOST_IGNORED_AREAS)
  expect(areas.every((area) => limited.some((outer) => covers(outer, area)))).toBe(true)
  expect(limitAreas(areas.slice(0, MOST_IGNORED_AREAS))).toEqual(areas.slice(0, MOST_IGNORED_AREAS))
})
