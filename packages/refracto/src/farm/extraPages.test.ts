import { expect, it } from "vite-plus/test"
import { createExtraPages } from "./extraPages.ts"

/** Two pages, and two more if there is room, on a machine that is as busy as a test says. */
function startPages() {
  const room = { worked: 0, all: 0, freeMemory: 4 }
  let time = 0
  const pages = createExtraPages({ usual: 2, most: 4, measure: () => ({ ...room }), now: () => time })

  return {
    ...pages,
    /** Captures for some seconds, and tells how many pages work afterwards. */
    work(
      this: void,
      seconds: number,
      {
        load,
        freeMemory = 3,
        leftMs = 30_000,
        storyMs = 500
      }: { load: number; freeMemory?: number; leftMs?: number; storyMs?: number }
    ) {
      time += seconds * 1000
      room.all += seconds * 4000
      room.worked += seconds * 4000 * load
      room.freeMemory = freeMemory
      pages.review(storyMs, leftMs)

      return pages.count()
    }
  }
}

it("adds pages once the usual ones leave the processors enough time", async () => {
  const { isWanted, work } = startPages()
  const third = isWanted(2)

  expect([work(4, { load: 0.9 }), work(1, { load: 0.4 }), work(3, { load: 0.4 })]).toEqual([2, 2, 4])
  expect(await third).toBe(true)
})

it("adds no page when the usual ones already need most of the memory", () => {
  const { work } = startPages()

  expect([work(4, { load: 0.4, freeMemory: 1.4 }), work(4, { load: 0.4 })]).toEqual([2, 4])
})

it("adds no page to a project whose code takes long to start", () => {
  const { work } = startPages()

  expect([work(20, { load: 0.9, storyMs: 20_000 }), work(4, { load: 0.3 })]).toEqual([2, 2])
})

it("adds pages that start slowly when the run still lasts long enough", () => {
  const { work } = startPages()

  expect([work(4, { load: 0.3, storyMs: 20_000, leftMs: 35_000 }), work(4, { load: 0.3, leftMs: 60_000 })]).toEqual([
    2, 4
  ])
})

it("goes on with one page when more are too much, and adds others again if there is room", () => {
  const { limitTo, work } = startPages()
  limitTo(1)

  expect([work(1, { load: 0.2 }), work(3, { load: 0.2, freeMemory: 1.9 }), work(4, { load: 0.2 })]).toEqual([1, 1, 2])
})

it("goes by the warm-up, because the pages already have the code after that", () => {
  const { start, work } = startPages()
  start(20_000)

  expect(work(4, { load: 0.3 })).toBe(2)
})

it("doesn't count what the processors did before the real work", () => {
  const { start, work } = startPages()
  work(2, { load: 0 })
  start()

  expect(work(4, { load: 0.8 })).toBe(2)
})

it("lets a waiting page go when the work is done", async () => {
  const { end, isWanted } = startPages()
  const third = isWanted(2)
  end()

  expect(await third).toBe(false)
  expect(await isWanted(0)).toBe(true)
})
