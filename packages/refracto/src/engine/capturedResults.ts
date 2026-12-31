import type { StoryResult } from "../contracts/runRecord.ts"
import { createSpool } from "../spool.ts"
import { compareText } from "./capturePlan.ts"

const RESULTS_PER_BATCH = 250
const BYTES_PER_BATCH = 4 * 1024 * 1024

/** Workers finish out of order. Sort their keys once and replay the original results for the review and capture cache. */
export function captureResults() {
  const spool = createSpool()
  const records = spool.table<StoryResult>()

  function keep(result: StoryResult) {
    records.set(result.key, result)
  }

  function sort(mark: (result: StoryResult) => StoryResult) {
    const keys = [...records.keys()].sort(compareText)

    function* compared() {
      for (const key of keys) {
        yield mark(records.get(key)!)
      }
    }

    /** All modes of a story belong together, even if that takes the batch over its target size. */
    function* batches(prepare: (result: StoryResult) => StoryResult) {
      let batch: StoryResult[] = []
      let bytes = 0

      for (const result of compared()) {
        if (
          (batch.length >= RESULTS_PER_BATCH || bytes >= BYTES_PER_BATCH) &&
          batch.at(-1)?.storyId !== result.storyId
        ) {
          yield batch
          batch = []
          bytes = 0
        }

        bytes += records.bytes(result.key)
        batch.push(prepare(result))
      }

      if (batch.length) {
        yield batch
      }
    }

    return { compared, batches }
  }

  return { keep, sort, close: () => spool.close() }
}
