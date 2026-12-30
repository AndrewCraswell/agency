import { orderBy, uniqBy } from "es-toolkit"
import { expect, it } from "vite-plus/test"
import { keepBest, keepBestOfGroups } from "./keepBest.ts"

/** The same numbers each time, with many that are equal. */
const items = Array.from({ length: 200 }, (_, index) => ({
  index,
  group: `group ${(index * 7) % 11}`,
  size: (index * 37) % 23
}))

const largestFirst = orderBy(items, [({ size }) => size], ["desc"])

it("keeps what sorting everything would put first", () => {
  const { add, best } = keepBest<(typeof items)[number]>(5, (one, other) => other.size - one.size)
  items.forEach(add)

  expect(best).toEqual(largestFirst.slice(0, 5))
})

it("keeps only the best one of each group", () => {
  const { add, best } = keepBestOfGroups<(typeof items)[number]>(
    5,
    ({ group }) => group,
    (one, other) => other.size - one.size
  )

  items.forEach(add)

  expect(best).toEqual(uniqBy(largestFirst, ({ group }) => group).slice(0, 5))
})
