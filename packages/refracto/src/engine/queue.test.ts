import { expect, it } from "vite-plus/test"
import { runQueue, takeInTurn } from "./queue.ts"

it("gives every item to one worker, and a slow item doesn't hold up the others", async () => {
  const done: string[] = []
  const { promise: lastIsDone, resolve: finishLast } = Promise.withResolvers<void>()

  await runQueue({
    next: takeInTurn(["slow", "a", "b", "last"]),
    workers: 2,
    startWorker: async () => ({
      run: async (item: string) => {
        if (item === "slow") {
          await lastIsDone
        }

        done.push(item)

        if (item === "last") {
          finishLast()
        }
      },
      stop: () => Promise.resolve()
    })
  })

  expect(done).toEqual(["a", "b", "last", "slow"])
})

it("stops every worker and starts no more items after a failure", async () => {
  const started: number[] = []
  let running = 0

  const result = runQueue({
    next: takeInTurn([1, 2, 3, 4, 5, 6]),
    workers: 2,
    startWorker: async () => {
      running += 1

      return {
        run: async (item: number) => {
          started.push(item)
          await Promise.resolve()

          if (item === 1) {
            throw new Error("The disk is full.")
          }
        },
        stop: async () => {
          running -= 1
        }
      }
    }
  })

  await expect(result).rejects.toThrow("The disk is full.")
  expect(running).toBe(0)
  expect(started).not.toContain(6)
})

it("doesn't wait for more items after a failure", async () => {
  const result = runQueue({
    next: (worker) => (worker === 0 ? Promise.resolve("broken") : new Promise<never>(() => undefined)),
    workers: 2,
    startWorker: async () => ({
      run: () => Promise.reject(new Error("The browser is gone.")),
      stop: () => Promise.resolve()
    })
  })

  await expect(result).rejects.toThrow("The browser is gone.")
})

it("doesn't wait for more items when a worker can't start", async () => {
  let started = 0
  let stopped = 0

  const result = runQueue({
    next: () => new Promise<never>(() => undefined),
    workers: 2,
    startWorker: async () => {
      started += 1

      if (started === 2) {
        throw new Error("The page didn't open.")
      }

      return {
        run: () => Promise.resolve(),
        stop: async () => {
          stopped += 1
        }
      }
    }
  })

  await expect(result).rejects.toThrow("The page didn't open.")
  expect(stopped).toBe(1)
})
