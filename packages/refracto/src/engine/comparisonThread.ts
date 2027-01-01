import { parentPort } from "node:worker_threads"
import type { Box } from "../contracts/runRecord.ts"
import { measureImages, type Measurement } from "./imageComparison.ts"

export interface ComparisonRequest {
  before: Uint8Array
  after: Uint8Array
  /** Places in `after` where nothing counts as a change. */
  ignoredAreas: readonly Box[]
}

export type ComparisonReply = Measurement | { status: "failed"; message: string }

parentPort?.on("message", async (request: ComparisonRequest) => {
  parentPort?.postMessage(await compareSafely(request))
})

async function compareSafely({ before, after, ignoredAreas }: ComparisonRequest): Promise<ComparisonReply> {
  try {
    return await measureImages(before, after, ignoredAreas)
  } catch (error) {
    return { status: "failed", message: error instanceof Error ? error.message : String(error) }
  }
}
