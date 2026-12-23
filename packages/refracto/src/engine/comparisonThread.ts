import { parentPort } from "node:worker_threads"
import { compareImages, type ImageDifference } from "./imageComparison.ts"

export interface ComparisonRequest {
  before: Uint8Array
  after: Uint8Array
}

export type ComparisonReply = ImageDifference | { status: "failed"; message: string }

parentPort?.on("message", ({ before, after }: ComparisonRequest) => {
  parentPort?.postMessage(compareSafely(before, after))
})

function compareSafely(before: Uint8Array, after: Uint8Array): ComparisonReply {
  try {
    return compareImages(before, after)
  } catch (error) {
    return { status: "failed", message: error instanceof Error ? error.message : String(error) }
  }
}
