import { isEqual } from "es-toolkit"
import type { PictureSizes, RunRecord, StoryResult } from "../contracts/runRecord.ts"

/** What a story's result needs in memory when an earlier run has all of its values. */
const RESULT_BYTES = 100

export interface SharedRun {
  run: RunRecord
  /** About what the run needs in memory, without the values that an earlier run has, too. */
  bytes: number
}

/**
 * Nearly all stories have the same result as in the run before, and each run has its own copy. This returns a function that
 * replaces such copies in one run after another, so that they all have the same objects.
 */
export function shareRuns(earlier: readonly RunRecord[]): (run: RunRecord) => SharedRun {
  const results = new Map<string, StoryResult>()
  let sizes: PictureSizes | undefined

  function remember({ results: remembered, pictureSizes }: RunRecord) {
    for (const result of remembered) {
      results.set(result.key, result)
    }

    sizes = pictureSizes ?? sizes
  }

  earlier.forEach(remember)

  return ({ results: ownResults, pictureSizes, ...rest }) => {
    let bytes = measure(rest) + ownResults.length * RESULT_BYTES

    const share = <Item extends object>(item: Item, known: Item | undefined): Item => {
      const shared = shareValues(item, known)
      bytes += shared.bytes

      return shared.item
    }

    const run = {
      ...rest,
      results: ownResults.map((result) => share(result, results.get(result.key))),
      ...(pictureSizes && { pictureSizes: share(pictureSizes, sizes) })
    }

    remember(run)

    return { run, bytes }
  }
}

interface SharedValues<Item> {
  item: Item
  bytes: number
}

function shareValues<Item extends object>(item: Item, known: Item | undefined): SharedValues<Item> {
  if (!known) {
    return { item, bytes: measure(item) }
  }

  const shared = { ...item }
  let bytes = 0

  for (const name in item) {
    if (item[name] === known[name] || isEqual(item[name], known[name])) {
      shared[name] = known[name]
    } else {
      bytes += measure(item[name])
    }
  }

  const isSame = bytes === 0 && Object.keys(item).length === Object.keys(known).length

  return { item: isSame ? known : shared, bytes }
}

const measure = <Value>(value: Value) => JSON.stringify(value)?.length ?? 0
