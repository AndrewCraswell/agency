import { expect, it } from "vite-plus/test"
import { createWarmUp } from "./warmUp.ts"

/** Warms up two pages for sure and one more if there is room, with processors that are `load` busy. */
async function warmUp({
  load,
  storyMs = 500,
  isOver = new Promise(() => undefined)
}: {
  load: number
  storyMs?: number
  isOver?: Promise<unknown>
}) {
  let time = 0
  let clock = 0

  const { hasRoom, next } = createWarmUp({
    stories: Array.from({ length: 32 }, (_value, index) => index),
    sure: 2,
    isOver,
    now: () => clock,
    measure: () => {
      time += 1000

      return { worked: time * load, all: time, freeMemory: 3, allMemory: 4 }
    }
  })

  async function countStories(page: number): Promise<number> {
    let count = 0

    while ((await next(page)) !== null) {
      count += 1
      clock += storyMs
    }

    return count
  }

  const counts = await Promise.all([0, 1, 2].map(countStories))

  return { counts, hasRoom: await hasRoom() }
}

it("adds a page when the usual ones leave the processors enough time", async () => {
  expect(await warmUp({ load: 0.5 })).toEqual({ counts: [2, 2, 1], hasRoom: true })
})

it("adds no page when the usual ones keep the processors busy", async () => {
  expect(await warmUp({ load: 0.8 })).toEqual({ counts: [2, 2, 0], hasRoom: false })
})

it("adds no page to a project whose code takes long to start", async () => {
  expect(await warmUp({ load: 0.3, storyMs: 20_000 })).toEqual({ counts: [2, 2, 0], hasRoom: false })
})

it("knows that the pages are slow before the first one is finished", async () => {
  let clock = 0

  const { isSlow, next } = createWarmUp({
    stories: [1, 2],
    sure: 2,
    isOver: new Promise(() => undefined),
    now: () => clock,
    measure: () => ({ worked: 0, all: 1, freeMemory: 3, allMemory: 4 })
  })

  const before = isSlow()
  await next(0)
  clock = 5000
  const soon = isSlow()
  clock = 9000

  expect([before, soon, isSlow()]).toEqual([false, false, true])
})

it("stops at once when the real work is there", async () => {
  expect(await warmUp({ load: 0.5, isOver: Promise.resolve() })).toMatchObject({ hasRoom: false })
})
