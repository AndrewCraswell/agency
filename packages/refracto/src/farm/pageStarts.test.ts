import { expect, it } from "vite-plus/test"
import { createPageStarts } from "./pageStarts.ts"

it("remembers only the extra loading time of the first story on a page", () => {
  const starts = createPageStarts(null)
  starts.note({ ms: 9000, isFirst: true, startMs: 3200 })
  starts.note({ ms: 1000, startMs: 200 })
  expect(starts.remember()).toEqual({ cold: [3000] })
})

it("goes by pages that are still starting when nobody knows yet how long that takes", () => {
  const { note, whenCold } = createPageStarts(null)
  note({ ms: 4000, isFirst: true, startMs: 3000 })

  expect(whenCold([8000, 9000])).toEqual([3000, 8000, 9000])
  expect(whenCold([8000])).toEqual([3000])
})

it("expects slower starts as soon as this run has them", () => {
  const { note, whenCold } = createPageStarts({ cold: [2000] })

  expect(whenCold([])).toEqual([2000])

  note({ ms: 9000, isFirst: true, startMs: 8000 })

  expect(whenCold([])).toEqual([8000])
})
