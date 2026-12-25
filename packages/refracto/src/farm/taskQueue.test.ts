import { expect, it } from "vite-plus/test"
import { createTaskQueue } from "./taskQueue.ts"

/** A queue with a clock that only moves when a test says so. */
function startQueue(count: number) {
  let time = 0

  const queue = createTaskQueue(
    Array.from({ length: count }, (_value, id) => `task ${id}`),
    () => time
  )

  return {
    ...queue,
    take: (machine: string, workers = 2) => queue.take(machine, workers).map(({ id }) => id),
    wait: (ms: number) => void (time += ms)
  }
}

it("hands out several tasks at the start of a large run, and single ones at the end", () => {
  const { take } = startQueue(30)

  expect(take("a")).toEqual([0, 1, 2, 3, 4])
  expect(take("b")).toEqual([5, 6, 7, 8])

  while (take("a").length > 1) {
    // Until only a few are left.
  }

  expect(take("b")).toHaveLength(1)
})

it("lets a free machine try what another one is slow with, and counts only the first answer", () => {
  const { finish, isFinished, take, wait } = startQueue(2)

  expect(take("fast")).toEqual([0])
  expect(take("slow")).toEqual([1])

  wait(1000)

  expect(finish("fast", 0)).toBe(true)
  expect(take("fast")).toEqual([])

  wait(1500)

  expect(take("slow")).toEqual([])
  expect(take("fast")).toEqual([1])
  expect(take("third")).toEqual([])
  expect(finish("fast", 1)).toBe(true)
  expect(isFinished()).toBe(true)
  expect(finish("slow", 1)).toBe(false)
})

it("gives the tasks of a lost machine to another one first", () => {
  const { release, take } = startQueue(3)

  expect(take("lost")).toEqual([0])
  expect(release("lost")).toBeNull()
  expect(take("other")).toEqual([0])
})

it("names the task that stops every machine", () => {
  const { release, take } = startQueue(1)

  const problems = ["a", "b", "c"].map((machine) => {
    take(machine)

    return release(machine)?.text ?? null
  })

  expect(problems).toEqual([null, null, "task 0"])
})
