import { isEqual } from "es-toolkit"
import type { PictureSizes, RunRecord, StoryResult } from "../contracts/runRecord.ts"

/** What a story's result needs in memory when another run has all of its values. */
const RESULT_BYTES = 100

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
 * Returns a function that says about how much memory one run after another needs, measured as text. A value that the runs
 * share only counts for the first one.
 */
export function measureRuns(): (run: RunRecord) => number {
  const last = rememberLast()

  return (run) => {
    const { results, pictureSizes, ...rest } = run
    let bytes = measure(rest) + results.length * RESULT_BYTES

    for (const result of results) {
      bytes += measureOwn(result, last.findResult(result.key))
    }

    if (pictureSizes) {
      bytes += measureOwn(pictureSizes, last.findSizes())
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

function measureOwn<Item extends object>(item: Item, known: Item | undefined): number {
  if (!known) {
    return measure(item)
  }

  let bytes = 0

  if (item !== known) {
    for (const name in item) {
      bytes += item[name] === known[name] ? 0 : measure(item[name])
    }
  }

  return bytes
}

const measure = <Value>(value: Value) => JSON.stringify(value)?.length ?? 0
