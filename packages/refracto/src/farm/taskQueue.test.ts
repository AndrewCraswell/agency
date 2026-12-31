import { expect, it } from "vite-plus/test"
import { createTaskQueue, type TaskMemories } from "./taskQueue.ts"

/** A queue with a clock that only moves when a test says so. */
function startQueue(count: number, memories?: TaskMemories) {
  let time = 0

  const queue = createTaskQueue(
    Array.from({ length: count }, (_value, id) => ({ name: `task ${id}`, text: `text ${id}` })),
    memories,
    () => time
  )

  return {
    ...queue,
    take: (machine: string, { canTest = true, isAhead = false, pages = 1, workers = 2 } = {}) =>
      queue.take(machine, { canTest: () => canTest, isAhead, pages, workers }).map(({ id }) => id),
    finish: (machine: string, id: number, ms = 1000) => queue.finish(machine, id, { ms, note: `note ${id}` }),
    wait: (ms: number) => void (time += ms)
  }
}

it("hands out several tasks at the start of a large run, and single ones at the end", () => {
  const { take } = startQueue(30)
  const counts = Array.from({ length: 10 }, () => take("a").length)

  expect(counts).toEqual([6, 5, 4, 3, 3, 2, 2, 2, 2, 1])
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

it("lets another machine try when the second one is slow as well", () => {
  const { take, wait } = startQueue(1)
  const takers: string[] = []

  for (const machine of ["a", "b", "c", "d", "e"]) {
    if (take(machine).length > 0) {
      takers.push(machine)
    }

    wait(2500)
  }

  expect(takers).toEqual(["a", "b", "c", "d"])
})

it("gives more to a machine that still has work only while there is enough for everyone", () => {
  const { take } = startQueue(4)

  expect(take("a", { isAhead: true, workers: 3 })).toEqual([0])
  expect(take("a", { isAhead: true, workers: 3 })).toEqual([])
  expect(take("b", { workers: 3 })).toEqual([1])
})

it("keeps a long task for a machine that can begin it now", () => {
  const long = { ms: 20_000 }
  const usual = Object.fromEntries(Array.from({ length: 40 }, (_value, id) => [`task ${id}`, { ms: 1000 }]))
  const { take, wait } = startQueue(40, { ...usual, "task 0": long, "task 1": long, "task 2": long })

  expect(take("a", { workers: 3 })).toEqual([0, 39])
  expect(take("a", { isAhead: true, workers: 3 })).toEqual([])
  expect(take("b", { workers: 3 })).toEqual([1, 38])

  wait(20_000)

  expect(take("a", { isAhead: true, workers: 3 })).toEqual([2])
})

it("starts with what took longest in earlier runs, then with what is new", () => {
  const { take } = startQueue(6, {
    "task 0": { ms: 500 },
    "task 1": { ms: 400 },
    "task 2": { ms: 3000 },
    "task 4": { ms: 9000 },
    "task 5": { ms: 450 }
  })

  const order = Array.from({ length: 6 }, () => take("a", { workers: 6 })).flat()

  expect(order).toEqual([4, 2, 3, 0, 1, 5])
})

it("remembers how long each task took, and what its machine noted", () => {
  const { finish, memories, take } = startQueue(2, { "task 0": { ms: 2000 } })
  take("a")
  take("a")
  finish("a", 0, 1000)
  finish("a", 1, 700)

  expect(memories()).toEqual({ "task 0": { ms: 1500, note: "note 0" }, "task 1": { ms: 700, note: "note 1" } })
})

it("expects all tasks to be faster when a whole run was, and still remembers how they differ", () => {
  const times = Array.from({ length: 60 }, (_value, id) => (id % 2 === 0 ? 1000 : 3000))
  const { finish, memories } = startQueue(60, Object.fromEntries(times.map((ms, id) => [`task ${id}`, { ms }])))
  times.forEach((_ms, id) => finish("a", id, 500))

  const next = Object.values(memories()).map(({ ms }) => ms)

  expect(next.slice(0, 2)).toEqual([375, 625])
  expect(next.reduce((sum, ms) => sum + ms)).toBe(60 * 500)
})

it("doesn't remember the time for work that the next run won't have", () => {
  const { finish, memories, nextWorkMs } = createTaskQueue([{ name: "new look", text: "" }])
  finish("a", 0, { ms: 2000, nextMs: 900 })

  expect(memories()).toEqual({ "new look": { ms: 900 } })
  expect(nextWorkMs()).toBe(900)
})

it("doesn't take the time that a page needed to start for the time of its first task", () => {
  const { finish, memories, nextWorkMs, workLeftMs } = createTaskQueue(
    ["known", "new", "usual", "left"].map((name) => ({ name, text: name })),
    { known: { ms: 800 } }
  )

  finish("a", 0, { ms: 20_000, isFirst: true })
  finish("a", 1, { ms: 20_000, isFirst: true })
  finish("a", 2, { ms: 1000 })

  expect(memories()).toEqual({ known: { ms: 800 }, new: { ms: 1000 }, usual: { ms: 1000 } })
  expect(nextWorkMs()).toBe(800 + 1000 + 1000)
  expect(workLeftMs()).toBe(1000)
})

it.each([
  ["a known task", { story: { ms: 1000 } }, 1000],
  ["a new task", {}, 1500]
])("leaves out the start of a page when %s was the only one", (_case, before, ms) => {
  const { finish, memories, nextWorkMs } = createTaskQueue([{ name: "story", text: "" }], before)
  finish("a", 0, { ms: 21_000, isFirst: true })

  expect(memories()).toEqual({ story: { ms } })
  expect(nextWorkMs()).toBe(ms)
})

it("expects a long task to be long again, although it was the first of its page", () => {
  const { finish, nextWorkMs } = createTaskQueue(
    ["long", "short"].map((name) => ({ name, text: name })),
    { long: { ms: 30_000 }, short: { ms: 100 } }
  )

  finish("a", 0, { ms: 32_000, isFirst: true })
  finish("a", 1, { ms: 100 })

  expect(nextWorkMs()).toBe(30_100)
})

it("notices that a long task has become faster, although it is always the first of its page", () => {
  const { finish, memories, nextWorkMs } = createTaskQueue([{ name: "long", text: "" }], { long: { ms: 30_000 } })
  finish("a", 0, { ms: 22_000, isFirst: true, startMs: 20_000 })

  expect(nextWorkMs()).toBe(2000)
  expect(memories()).toEqual({ long: { ms: 16_000 } })
})

it("counts the time that every task needs for its own code, for the first one of a page too", () => {
  const { finish, nextWorkMs } = createTaskQueue([
    { name: "first", text: "" },
    { name: "later", text: "" }
  ])

  finish("a", 0, { ms: 6000, isFirst: true, startMs: 5000 })
  finish("a", 1, { ms: 2000, startMs: 1000 })

  expect(nextWorkMs()).toBe(4000)
})

it("goes by the finished tasks to tell how much work is left", () => {
  const { finish, take, wait, workLeftMs } = startQueue(4, {
    "task 0": { ms: 1000 },
    "task 1": { ms: 1000 },
    "task 2": { ms: 3000 }
  })

  const before = workLeftMs()
  finish("a", 0, 2000)

  expect(before).toBeGreaterThan(5000)
  expect(workLeftMs()).toBe(2000 + 6000 + 2000)

  take("a", { workers: 1 })
  wait(500)

  expect(workLeftMs()).toBeLessThan(10_000)
})

it("counts the full time of tasks that a machine has but hasn't begun", () => {
  const times = Object.fromEntries(Array.from({ length: 12 }, (_value, index) => [`task ${index}`, { ms: 1000 }]))
  const { finish, take, wait, workLeftMs } = startQueue(12, times)

  expect(take("a", { pages: 2, workers: 1 }).length).toBeGreaterThan(3)
  wait(500)
  expect(workLeftMs()).toBe(12_000 - 2 * 500)

  wait(500)
  finish("a", 0, 1000)
  finish("a", 1, 1000)
  expect(workLeftMs()).toBe(10_000)
})

it("knows how far the other pages of a machine are when one finishes a task", () => {
  const { finish, take, wait, workLeftMs } = startQueue(3, {
    "task 0": { ms: 20_000 },
    "task 1": { ms: 20_000 },
    "task 2": { ms: 1000 }
  })

  const taken = Array.from({ length: 3 }, () => take("a", { pages: 3, workers: 3 })).flat()
  wait(1000)
  finish("a", 2, 1000)

  expect(taken.toSorted((a, b) => a - b)).toEqual([0, 1, 2])
  expect(workLeftMs()).toBe(2 * 19_000)
})

it("knows what a machine does next when another one was faster with its task", () => {
  const { finish, take, wait, workLeftMs } = startQueue(2, { "task 0": { ms: 10_000 }, "task 1": { ms: 10_000 } })
  const [first, second] = [...take("slow", { workers: 1 }), ...take("slow", { workers: 1 })]
  wait(40_000)
  expect(take("fast", { workers: 1 })).toEqual([first])
  finish("fast", first!, 10_000)
  const before = workLeftMs()

  // The slow machine gives its own answer too, and only then goes on with the second task.
  wait(1000)
  finish("slow", first!, 41_000)
  wait(5000)

  expect(second).toBeDefined()
  expect([before, workLeftMs()]).toEqual([10_000, 5000])
})

it("counts only the time of the machine that is left when two did the same task", () => {
  const { release, take, wait, workLeftMs } = startQueue(1, { "task 0": { ms: 10_000 } })
  take("lost")
  wait(40_000)
  take("other")
  wait(2000)
  release("lost")

  expect(workLeftMs()).toBe(8000)
})

it("counts the full time of a lost machine's tasks again", () => {
  const { release, take, wait, workLeftMs } = startQueue(1, { "task 0": { ms: 3000 } })
  take("lost")
  wait(2000)
  const before = workLeftMs()
  release("lost")

  expect([before, workLeftMs()]).toEqual([1000, 3000])
})

it("gives the tasks of a lost machine to another one first", () => {
  const { release, take } = startQueue(2)

  expect(take("lost")).toEqual([0])
  expect(release("lost")).toBeNull()
  expect(take("other")).toEqual([0])
})

it("gives a task that could be why machines stopped to one that does nothing else", () => {
  const { finish, release, suspectCount, take } = startQueue(9)

  const lost = ["a", "b"].map((machine) => {
    const begun = take(machine, { pages: 2 }).slice(0, 2)
    release(machine, { isBlamed: false })

    return begun
  })

  expect(lost).toEqual([
    [0, 8],
    [0, 7]
  ])
  expect(suspectCount()).toBe(1)
  expect(take("full", { canTest: false, pages: 2 })).not.toContain(0)
  expect(take("alone")).toEqual([0])
  expect(take("alone", { isAhead: true })).toEqual([])
  expect(take("alone")).toEqual([])

  finish("alone", 0)

  expect(take("alone")).toContain(8)
})

it("lets only a machine that does nothing else try such a task too when the first one is slow", () => {
  const { finish, release, take, wait } = startQueue(2)

  expect(take("busy")).toEqual([0])

  for (const machine of ["a", "b"]) {
    expect(take(machine, { pages: 2 })).toEqual([1])
    release(machine, { isBlamed: false })
  }

  expect(take("alone")).toEqual([1])
  wait(5000)
  finish("busy", 0)

  expect(take("full", { canTest: false, pages: 2 })).toEqual([])
  expect(take("busy")).toEqual([1])
  expect(take("third")).toEqual([])
})

it("names a task that stops one machine after the other even if none of them has only one page", () => {
  const { release, take } = startQueue(1)

  const problems = Array.from({ length: 5 }, (_value, machine) => {
    take(`${machine}`, { pages: 2 })

    return release(`${machine}`, { isBlamed: false })?.text ?? null
  })

  expect(problems).toEqual([null, null, null, null, "text 0"])
})

it("names a task after five machines in all, however many pages they had", () => {
  const { release, take } = startQueue(1)

  const problems = [2, 2, 2, 2, 1].map((pages, machine) => {
    take(`${machine}`, { pages })

    return release(`${machine}`, { isBlamed: pages === 1 })?.text ?? null
  })

  expect(problems).toEqual([null, null, null, null, "text 0"])
})

it("names the task that stops every machine", () => {
  const { release, take } = startQueue(1)

  const problems = ["a", "b", "c"].map((machine) => {
    take(machine)

    return release(machine)?.text ?? null
  })

  expect(problems).toEqual([null, null, "text 0"])
})

it("never duplicates a slow screenshot on a worker for a different browser", () => {
  let now = 0
  const queue = createTaskQueue([{ name: "fox", text: "fox", browser: "firefox" }], {}, () => now)
  const options = { pages: 1, workers: 2, isAhead: false }
  queue.take("a", { ...options, browsers: ["firefox"] })
  now = 5000
  expect(queue.take("b", { ...options, browsers: ["chromium"] })).toEqual([])
  expect(queue.take("c", { ...options, browsers: ["firefox"] })).toEqual([{ id: 0, text: "fox" }])
})
