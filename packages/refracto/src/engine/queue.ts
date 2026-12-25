export interface QueueWorker<Item, Result> {
  run(item: Item): Promise<Result>
  stop(): Promise<void>
}

/**
 * Shares items between workers, each taking the next item when it is free. Results keep the order of the items.
 * If a worker rejects, the others finish their current item and stop.
 */
export async function runQueue<Item, Result>(options: {
  items: readonly Item[]
  workers: number
  startWorker(this: void): Promise<QueueWorker<Item, Result>>
}): Promise<Result[]> {
  const { items, startWorker } = options
  const results: Result[] = []
  let next = 0
  let stopped = false

  async function work() {
    const worker = await startWorker()

    try {
      while (!stopped && next < items.length) {
        const index = next
        next += 1
        results[index] = await worker.run(items[index]!)
      }
    } catch (error) {
      stopped = true
      throw error
    } finally {
      await worker.stop()
    }
  }

  const count = Math.min(Math.max(1, options.workers), items.length)
  const outcomes = await Promise.allSettled(Array.from({ length: count }, work))
  const failure = outcomes.find((outcome) => outcome.status === "rejected")

  if (failure) {
    throw failure.reason
  }

  return results
}
