import { expect, it } from "vite-plus/test"
import { arePricesRecent, comparePrices, guessUsage } from "./estimatePrices.ts"

const USAGE = { runs: 240, stories: 320, sizes: 1, changed: 5 }

it("calculates a month at Chromatic and at Refracto, with 5% changed and with everything", () => {
  const { pictures, usual, all } = comparePrices(USAGE)

  expect(pictures).toBe(76_800)
  expect(usual.chromatic).toMatchObject({ counted: 18_432, plan: { name: "Starter" }, extra: 0, price: 179 })
  expect(usual.refracto).toMatchObject({ counted: 3840, plan: { name: "Team" }, extra: 0, price: 99 })
  expect(all.chromatic).toMatchObject({ counted: 76_800, plan: { name: "Pro" }, extra: 0, price: 399 })
  expect(all.refracto).toMatchObject({ counted: 76_800, plan: { name: "Team" }, extra: 0, price: 99 })
})

it("adds the pictures above a plan, and moves to the next one when that is cheaper", () => {
  const { usual, all } = comparePrices({ ...USAGE, runs: 600, stories: 1600 })

  expect(usual.chromatic).toMatchObject({ counted: 230_400, plan: { name: "Pro" }, extra: 145_400, price: 1562 })
  expect(all.chromatic).toMatchObject({ extra: 875_000, price: 7399 })
  expect(all.refracto).toMatchObject({ counted: 960_000, plan: { name: "Organization" }, price: 499 })
  expect(comparePrices({ ...USAGE, runs: 400 }).all.refracto).toMatchObject({ plan: { name: "Team" }, price: 127 })
})

it("knows Chromatic’s free plan, which ends at its limit", () => {
  expect(comparePrices({ ...USAGE, runs: 10 }).all.chromatic).toMatchObject({ plan: { name: "Free" }, price: 0 })
  expect(comparePrices({ ...USAGE, runs: 20 }).all.chromatic).toMatchObject({ plan: { name: "Starter" }, price: 179 })
})

it("counts every screen size", () => {
  expect(comparePrices({ ...USAGE, sizes: 3 }).pictures).toBe(230_400)
})

it("guesses the stories from their files, and only when those were counted", () => {
  const usage = { pushes: 240, storyFiles: 96, isPublic: false }

  expect(guessUsage(usage)).toEqual({ runs: 240, stories: 580, sizes: 1, changed: 5 })
  expect(guessUsage({ ...usage, storyFiles: null }).stories).toBeNull()
  expect(guessUsage({ ...usage, pushes: 0 }).runs).toBe(100)
})

it("stops trusting Chromatic’s prices after 90 days", () => {
  expect(arePricesRecent(Date.parse("2027-03-25"))).toBe(true)
  expect(arePricesRecent(Date.parse("2027-03-27"))).toBe(false)
})
