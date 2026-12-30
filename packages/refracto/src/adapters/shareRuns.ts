import { isEqual } from "es-toolkit"
import type { PictureSizes, RunRecord, StoryResult } from "../contracts/runRecord.ts"
import { createEstimate, type EstimateMemory, OBJECT_BYTES, VALUE_BYTES } from "./estimateMemory.ts"

/**
 * Nearly all stories have the same result as in the run before, and each run has its own copy. This returns a function that
 * replaces such copies in one run after another, so that they all have the same objects.
 */
export function shareRuns(earlier: readonly RunRecord[]): (run: RunRecord) => RunRecord {
  const last = rememberLast()
  earlier.forEach(last.remember)

  return (run) => {
    const { pictureSizes } = run
    const sizes = last.findSizes()

    const shared = {
      ...run,
      results: run.results.map((result) => shareValues(result, last.findResult(result.key))),
      ...(pictureSizes && { pictureSizes: shareValues(pictureSizes, sizes) })
    }

    last.remember(shared)

    return shared
  }
}

/**
 * Returns a function that says about how much memory one run after another needs. A value that the runs share only counts
 * for the first one.
 */
export function measureRuns(): (run: RunRecord) => number {
  const last = rememberLast()
  const estimate = createEstimate()

  return (run) => {
    const { results, pictureSizes, ...rest } = run
    let bytes = estimate(rest)

    for (const result of results) {
      bytes += measureOwn(result, last.findResult(result.key), estimate)
    }

    if (pictureSizes) {
      bytes += measureOwn(pictureSizes, last.findSizes(), estimate)
    }

    last.remember(run)

    return bytes
  }
}

/** Has the last result of every story, whichever run it is from. */
function rememberLast() {
  const results = new Map<string, StoryResult>()
  let sizes: PictureSizes | undefined

  return {
    findResult: (key: string) => results.get(key),
    findSizes: () => sizes,
    remember(this: void, run: RunRecord) {
      for (const result of run.results) {
        results.set(result.key, result)
      }

      sizes = run.pictureSizes ?? sizes
    }
  }
}

function shareValues<Item extends object>(item: Item, known: Item | undefined): Item {
  if (!known || item === known) {
    return item
  }

  const shared = { ...item }
  let isSame = Object.keys(item).length === Object.keys(known).length

  for (const name in item) {
    if (item[name] === known[name] || isEqual(item[name], known[name])) {
      shared[name] = known[name]
    } else {
      isSame = false
    }
  }

  return isSame ? known : shared
}

function measureOwn<Item extends object>(item: Item, known: Item | undefined, estimate: EstimateMemory): number {
  if (!known) {
    return estimate(item)
  }

  if (item === known) {
    return VALUE_BYTES
  }

  let bytes = VALUE_BYTES + OBJECT_BYTES

  for (const name in item) {
    bytes += item[name] === known[name] ? VALUE_BYTES : estimate(item[name])
  }

  return bytes
}
