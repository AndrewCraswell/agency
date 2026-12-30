/** Returns a negative number when the first one is better. */
export type Compare<Item> = (one: Item, other: Item) => number

export interface Best<Item> {
  readonly best: readonly Item[]
  add(this: void, item: Item): void
}

/** Keeps the best few of many that pass by, the best one first. Of equal ones, the one that came first is better. */
export function keepBest<Item>(most: number, compare: Compare<Item>): Best<Item> {
  const best: Item[] = []

  return {
    best,
    add(item: Item) {
      const worse = best.findIndex((other) => compare(item, other) < 0)

      if (worse !== -1) {
        best.splice(worse, 0, item)
      } else if (best.length < most) {
        best.push(item)
      }

      best.splice(most)
    }
  }
}

/** Does the same with only the best one of each group. */
export function keepBestOfGroups<Item>(
  most: number,
  findGroup: (item: Item) => string,
  compare: Compare<Item>
): Best<Item> {
  const best: Item[] = []

  return {
    best,
    add(item: Item) {
      const known = best.findIndex((other) => findGroup(other) === findGroup(item))

      if (known !== -1) {
        if (compare(item, best[known]!) >= 0) {
          return
        }

        best.splice(known, 1)
      }

      const worse = best.findIndex((other) => compare(item, other) < 0)
      best.splice(worse === -1 ? best.length : worse, 0, item)
      best.splice(most)
    }
  }
}
