import { expect, it } from "vite-plus/test"
import { createPageStarts, type StartMemory } from "./pageStarts.ts"

/** One run in which every page starts the same way. Later stories need 200 ms to load. */
function run(last: StartMemory | null, { coldMs, warmMs = coldMs }: { coldMs: number; warmMs?: number }) {
  const starts = createPageStarts(last, 1000)
  const page = starts.canWarmUp ? { hadWarmUp: true, isWarm: true } : { hadWarmUp: false, isWarm: false }
  starts.note({ ms: 9000, isFirst: true, page, startMs: starts.canWarmUp ? warmMs : coldMs })
  starts.note({ ms: 1000, startMs: 200 })

  return { ...starts.remember(), didWarmUp: starts.canWarmUp }
}

it("remembers how much longer than usual the code took to start, whatever the story itself took", () => {
  expect(run(null, { coldMs: 3200 })).toMatchObject({ cold: [3000] })
  expect(run({ cold: [3000] }, { coldMs: 3200, warmMs: 700 })).toMatchObject({ cold: [3000], warm: [500] })
})

it("goes without a warm-up for more and more runs while it doesn't help", () => {
  const runs: boolean[] = []
  let last: StartMemory = { cold: [20_000] }

  for (let index = 0; index < 12; index += 1) {
    const { didWarmUp, ...next } = run(last, { coldMs: 20_200 })
    runs.push(didWarmUp)
    last = next
  }

  expect(runs.flatMap((didWarmUp, index) => (didWarmUp ? [index] : []))).toEqual([0, 2, 5, 10])
})

it("warms up before every run again as soon as it has helped", () => {
  const helped = run({ cold: [20_000], warmUp: { skip: 32, left: 0 } }, { coldMs: 20_200, warmMs: 1200 })

  expect(helped.warmUp).toEqual({ skip: 0, left: 0 })
})

it("goes by pages that are still starting when nobody knows yet how long that takes", () => {
  const { note, whenCold } = createPageStarts(null, 0)
  note({ ms: 4000, isFirst: true, page: { hadWarmUp: false, isWarm: false }, startMs: 3000 })

  expect(whenCold([8000, 9000])).toEqual([3000, 8000, 9000])
  expect(whenCold([8000])).toEqual([3000])
})

it("expects slower starts as soon as this run has them", () => {
  const { note, whenCold } = createPageStarts({ cold: [2000] }, 0)

  expect(whenCold([])).toEqual([2000])

  note({ ms: 9000, isFirst: true, page: { hadWarmUp: false, isWarm: false }, startMs: 8000 })

  expect(whenCold([])).toEqual([8000])
})
