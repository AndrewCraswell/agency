import { parentPort } from "node:worker_threads"
import type { Box } from "../contracts/runRecord.ts"
import { compareImages, type ImageDifference } from "./imageComparison.ts"

export interface ComparisonRequest {
  before: Uint8Array
  after: Uint8Array
  /** Places in `after` where nothing counts as a change. */
  ignoredAreas: readonly Box[]
}

export type ComparisonReply = ImageDifference | { status: "failed"; message: string }

parentPort?.on("message", (request: ComparisonRequest) => {
  parentPort?.postMessage(compareSafely(request))
})

function compareSafely({ before, after, ignoredAreas }: ComparisonRequest): ComparisonReply {
  try {
    return compareImages(before, after, ignoredAreas)
  } catch (error) {
    return { status: "failed", message: error instanceof Error ? error.message : String(error) }
  }
}
