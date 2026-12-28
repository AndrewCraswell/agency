import type { Box } from "@better-apps/refracto/contracts/runRecord"
import { expect, it } from "vite-plus/test"
import { cropPicture, findCloseUp, outlineAreas } from "./cropPicture.ts"

const place = { width: 500, height: 300 }

function contains([left, top, width, height]: Box, [x, y, areaWidth, areaHeight]: Box): boolean {
  return left <= x && top <= y && left + width >= x + areaWidth && top + height >= y + areaHeight
}

it("shows a picture as a whole when it is large enough to read", () => {
  expect(findCloseUp({ width: 800, height: 500 }, [[10, 10, 5, 5]], place)).toBeNull()
})

it("shows a small area of a large page at its real size", () => {
  const area: Box = [900, 2000, 40, 20]
  const closeUp = findCloseUp({ width: 1280, height: 4000 }, [area], place)

  expect(closeUp).toMatchObject({ hasEveryArea: true, part: [670, 1860, 500, 300] })
})

it("stays inside the picture when the area is in a corner", () => {
  expect(findCloseUp({ width: 1280, height: 4000 }, [[1270, 3990, 10, 10]], place)?.part).toEqual([780, 3700, 500, 300])
})

it("shows the largest area when they are too far apart", () => {
  const areas: Box[] = [
    [0, 0, 10, 10],
    [100, 3000, 200, 50],
    [900, 3900, 20, 20]
  ]

  const closeUp = findCloseUp({ width: 1280, height: 4000 }, areas, place)

  expect(closeUp?.hasEveryArea).toBe(false)
  expect(contains(closeUp!.part, areas[1]!)).toBe(true)
})

it("shows the whole picture when the area is almost as large", () => {
  expect(findCloseUp({ width: 1280, height: 4000 }, [[0, 0, 1280, 3900]], place)).toBeNull()
})

it("is empty outside the picture", () => {
  const picture = { width: 1, height: 1, data: Uint8Array.from([1, 2, 3, 255]) }

  expect([...cropPicture(picture, [0, 0, 2, 2]).data]).toEqual([1, 2, 3, 255, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])
})

it("outlines an area without covering it", () => {
  const picture = { width: 40, height: 40, data: new Uint8Array(40 * 40 * 4) }
  const { data } = outlineAreas(picture, [{ box: [15, 15, 10, 10], color: [255, 0, 0] }], 2)
  const isRed = (x: number, y: number) => data[(y * 40 + x) * 4] === 255
  const columns = Array.from({ length: 40 }, (_column, x) => x).filter((x) => isRed(x, 20))

  expect(columns).toEqual([9, 10, 29, 30])
})
