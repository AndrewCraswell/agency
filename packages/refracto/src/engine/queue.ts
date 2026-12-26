export interface QueueWorker<Item> {
  run(item: Item): Promise<void>
  stop(): Promise<void>
}

/**
 * Shares items between workers, each taking the next item when it is free. `next` returns null when there are none left.
 * If a worker rejects, the others finish their current item and stop.
 */
export async function runQueue<Item>(options: {
  next(this: void, worker: number): Promise<Item | null>
  workers: number
  startWorker(this: void): Promise<QueueWorker<Item>>
}): Promise<void> {
  const { next, startWorker, workers } = options
  let stopped = false

  async function work(index: number) {
    const worker = await startWorker()

    try {
      for (let item = await next(index); item !== null && !stopped; item = await next(index)) {
        await worker.run(item)
      }
    } catch (error) {
      stopped = true
      throw error
    } finally {
      await worker.stop()
    }
  }

  const outcomes = await Promise.allSettled(Array.from({ length: workers }, (_value, index) => work(index)))
  const failure = outcomes.find((outcome) => outcome.status === "rejected")

  if (failure) {
    throw failure.reason
  }
}

/** Hands out the items of a list, one at a time. */
export function takeInTurn<Item>(items: readonly Item[]): () => Promise<Item | null> {
  const left = items.values()

  return async () => {
    const { done, value } = left.next()

    return done ? null : value
  }
}
