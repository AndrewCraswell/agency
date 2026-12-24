import { once } from "node:events"
import { availableParallelism } from "node:os"
import path from "node:path"
import { Worker } from "node:worker_threads"
import type { Box } from "../contracts/runRecord.ts"
import type { ComparisonReply, ComparisonRequest } from "./comparisonThread.ts"
import type { ImageDifference } from "./imageComparison.ts"

/** Beside this file, and with the same extension: `.ts` in this repository, and `.js` in the published package. */
const threadFile = new URL(`comparisonThread${path.extname(import.meta.url)}`, import.meta.url)

export interface ComparisonPool {
  /** Nothing counts as a change inside the ignored areas, which are places in `after`. */
  compare(before: Uint8Array, after: Uint8Array, ignoredAreas?: readonly Box[]): Promise<ImageDifference>
  close(): Promise<void>
}

/**
 * Compares images on other threads. One comparison can take half a second, which would hold up every capture if it ran
 * beside them. Threads start only when they are needed, because most runs compare nothing.
 */
export function createComparisonPool(limit = Math.max(1, Math.floor(availableParallelism() / 4))): ComparisonPool {
  const threads: Worker[] = []
  const idle: Worker[] = []
  const waiting: ((thread: Worker) => void)[] = []

  async function take(): Promise<Worker> {
    const ready = idle.pop()

    if (ready) {
      return ready
    }

    if (threads.length < limit) {
      const thread = new Worker(threadFile)
      threads.push(thread)

      return thread
    }

    return new Promise((resolve) => waiting.push(resolve))
  }

  function giveBack(thread: Worker) {
    const next = waiting.shift()

    if (next) {
      next(thread)
    } else {
      idle.push(thread)
    }
  }

  return {
    async compare(before, after, ignoredAreas = []) {
      const thread = await take()

      try {
        const reply = once(thread, "message")
        thread.postMessage({ before, after, ignoredAreas } satisfies ComparisonRequest)
        const [message] = (await reply) as [ComparisonReply]

        if (message.status === "failed") {
          throw new Error(`Two images couldn't be compared. ${message.message}`)
        }

        return message
      } finally {
        giveBack(thread)
      }
    },
    async close() {
      await Promise.all(threads.map((thread) => thread.terminate()))
    }
  }
}
