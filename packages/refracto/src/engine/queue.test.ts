import { expect, it } from "vite-plus/test"
import { runQueue } from "./queue.ts"

it("returns results in the order of the items, whichever finishes first", async () => {
  const results = await runQueue({
    items: [30, 1, 10],
    workers: 3,
    startWorker: async () => ({
      run: async (delay) => {
        await new Promise((resolve) => setTimeout(resolve, delay))

        return `waited ${delay}`
      },
      stop: () => Promise.resolve()
    })
  })

  expect(results).toEqual(["waited 30", "waited 1", "waited 10"])
})

it("stops every worker and takes no more items after a failure", async () => {
  const started: number[] = []
  let running = 0

  const result = runQueue({
    items: [1, 2, 3, 4, 5, 6],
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
