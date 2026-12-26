import { expect, it } from "vite-plus/test"
import { createExtraPages } from "./extraPages.ts"

const PAGES = { usual: 2, most: 4 }

it("adds pages while most stories are captured twice, and takes them back afterwards", async () => {
  const { count, isWanted, note } = createExtraPages(PAGES)
  const third = isWanted(2)
  const before = count()
  note(true)
  note(true)

  expect(before).toBe(2)
  expect(await third).toBe(true)
  expect(count()).toBe(4)

  for (let story = 0; story < 4; story += 1) {
    note(false)
  }

  expect(count()).toBe(2)
})

it("adds no pages for a few new stories among many", () => {
  const { count, note } = createExtraPages(PAGES)

  const counts = [false, true, false, false, true, false].map((isTwice) => {
    note(isTwice)

    return count()
  })

  expect(counts).toEqual([2, 2, 2, 2, 2, 2])
})

it("lets a waiting page go when the work is done", async () => {
  const { end, isWanted } = createExtraPages(PAGES)
  const third = isWanted(2)
  end()

  expect(await third).toBe(false)
  expect(await isWanted(0)).toBe(true)
})

it("keeps all pages when the machine has room for them anyway", () => {
  const { addForGood, count, note } = createExtraPages(PAGES)
  addForGood()
  note(false)

  expect(count()).toBe(4)
})
