import { expect, it } from "vite-plus/test"
import { createWarmUp } from "./warmUp.ts"

/** Warms up two pages for sure and one more if there is room, with processors that are `load` busy. */
async function warmUp({ load, isOver = new Promise(() => undefined) }: { load: number; isOver?: Promise<unknown> }) {
  let time = 0

  const { isWanted, next } = createWarmUp({
    stories: Array.from({ length: 32 }, (_value, index) => index),
    sure: 2,
    isOver,
    measure: () => {
      time += 1000

      return { worked: time * load, all: time }
    }
  })

  async function countStories(page: number): Promise<number> {
    let count = 0

    while ((await next(page)) !== null) {
      count += 1
    }

    return count
  }

  const counts = await Promise.all([0, 1, 2].map(countStories))

  return { counts, wanted: await Promise.all([0, 1, 2].map(isWanted)) }
}

it("adds a page when the usual ones leave the processors enough time", async () => {
  expect(await warmUp({ load: 0.5 })).toEqual({ counts: [2, 2, 1], wanted: [true, true, true] })
})

it("adds no page when the usual ones keep the processors busy", async () => {
  expect(await warmUp({ load: 0.8 })).toEqual({ counts: [2, 2, 0], wanted: [true, true, false] })
})

it("stops at once when the real work is there", async () => {
  expect(await warmUp({ load: 0.5, isOver: Promise.resolve() })).toMatchObject({ wanted: [true, true, false] })
})
