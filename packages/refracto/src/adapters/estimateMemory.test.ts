import { expect, it } from "vite-plus/test"
import { createEstimate } from "./estimateMemory.ts"

/** What Node needs for them, measured on a computer with 64 bits. */
it.each([
  ["lists of four numbers", (index: number) => [index, 2, 3, 4], 88],
  ["empty lists", () => [], 40],
  ["short texts", (index: number) => `t${index}`, 32],
  ["texts in Chinese", () => "\u6F22".repeat(1000), 2030],
  ["objects with names of their own", (index: number) => ({ [`a${index}`]: 1, [`b${index}`]: 1 }), 250]
])("says about how much memory %s need", (_, create, bytes) => {
  const estimate = createEstimate()
  const values = Array.from({ length: 1000 }, (__, index) => create(index))
  const each = estimate(values) / values.length

  expect(each).toBeGreaterThan(bytes * 0.9)
  expect(each).toBeLessThan(bytes * 1.5)
})

it("counts the names of equal objects once", () => {
  const estimate = createEstimate()
  const first = estimate({ width: 1, height: 1 })

  expect(estimate({ width: 2, height: 2 })).toBeLessThan(first / 2)
})
