import { isString } from "es-toolkit"
import { expect, it, vi } from "vite-plus/test"
import { compressText } from "../compressedText.ts"
import type { MachineDescription } from "../engine/farmCrew.ts"
import {
  createCoordinator,
  type Coordinator,
  type LastRun,
  type MachinePlan,
  type RunPlan,
  type TaskBatch,
  type WorkRequest,
  type WorkResponse
} from "./coordinator.ts"
import type { TaskReport } from "./taskQueue.ts"

const PREPARATION = { files: "the Storybook", later: "its source maps", settings: "the settings" }

const createLastRun = (changes: Partial<LastRun> = {}): LastRun => ({
  tasks: {},
  workMs: {},
  pages: 1,
  ...changes
})

/** A run with machines that a test plays itself. `started` has every machine that was ever needed. */
function openRun({ lastRun = null, ...plan }: Partial<RunPlan> & { lastRun?: LastRun | null } = {}) {
  const finished: LastRun[] = []
  const started: number[] = []
  const silent: number[] = []

  const coordinator: Coordinator = createCoordinator({
    plan: { targetMs: 30_000, machines: 100, isPartial: false, ...plan },
    lastRun,
    onFinished: (run) => finished.push(run),
    onNeeded: (machines) => started.push(...machines),
    onSilent: (machine) => silent.push(machine)
  })

  let requests = 0

  const ask = (method: string, path: string, body?: BodyInit) =>
    new Request(`http://farm${path}`, { method, body: body ?? null })

  return {
    coordinator,
    prepare: () => coordinator.answerClient(ask("PUT", "/preparation", JSON.stringify(PREPARATION))),
    finished,
    started,
    /** The machines that it gave up on. */
    silent,
    async share(
      this: void,
      names: readonly (string | TaskBatch["tasks"][number])[],
      { from = 0, isLast = true }: Partial<TaskBatch> = {}
    ) {
      await coordinator.answerClient(ask("PUT", "/preparation", JSON.stringify(PREPARATION)))

      const batch: TaskBatch = {
        from,
        tasks: names.map((name) => (isString(name) ? { name, text: name } : name)),
        isLast
      }

      await coordinator.answerClient(ask("PUT", "/tasks", await compressText(JSON.stringify(batch))))
    },
    async work(
      this: void,
      machine: number,
      answers: [id: number, text: string, report: TaskReport][] = [],
      { number = (requests += 1), pages = 1, isAhead = false }: Partial<Omit<WorkRequest, "answers">> = {}
    ) {
      const body = JSON.stringify({ number, answers, isAhead, pages } satisfies WorkRequest)
      const response = await coordinator.answerMachine(String(machine), ask("POST", "/work", body))
      const work: WorkResponse = await response.json()

      return work
    },
    /** What a machine asks for first. */
    async readPlan(this: void, machine = 0) {
      const response = await coordinator.answerMachine(String(machine), ask("GET", "/plan"))
      const machinePlan: MachinePlan = await response.json()

      return machinePlan
    },
    sayAlive: (machine: number) => coordinator.answerMachine(String(machine), ask("POST", "/alive")),
    waitForMachine: () => coordinator.answerClient(ask("GET", "/machine")),
    sayReady: (machine: number, description?: MachineDescription) =>
      coordinator.answerMachine(String(machine), ask("POST", "/ready", JSON.stringify(description ?? {})))
  }
}

const namesOf = (count: number) => Array.from({ length: count }, (_value, index) => `task ${index}`)

const memoriesOf = (count: number, ms: number) => Object.fromEntries(namesOf(count).map((name) => [name, { ms }]))

it("gives the next run what it can start from, and keeps what is known about other tasks", async () => {
  const first = openRun({ machines: 1 })
  await first.share(["button", "card"])
  await first.work(0)
  await first.work(0, [
    [0, "done", { ms: 100 }],
    [1, "done", { ms: 900 }]
  ])

  const second = openRun({ machines: 1, lastRun: first.finished[0] ?? null })
  await second.share(["button"])
  await second.work(0)
  await second.work(0, [[0, "done", { ms: 300 }]])

  expect(await first.readPlan()).toEqual({ pages: null })
  expect(await second.readPlan()).toEqual({ pages: null })
  expect(first.finished).toMatchObject([{ workMs: { everything: 1000 } }])
  expect(second.finished).toMatchObject([{ tasks: { button: { ms: 200 }, card: { ms: 900 } } }])
})

it("starts more machines for more work, and never more than allowed", () => {
  const countFor = (workMs: number, plan: Partial<RunPlan> = {}) =>
    openRun({
      ...plan,
      lastRun: createLastRun({ workMs: { everything: workMs, changes: 1000 } })
    }).coordinator.machines()

  expect(countFor(1000)).toBe(1)
  expect(countFor(1_000_000)).toBeGreaterThan(30)
  expect(countFor(1_000_000, { targetMs: 60_000 })).toBeLessThan(countFor(1_000_000))
  expect(countFor(1_000_000, { machines: 20 })).toBe(20)
  expect(countFor(1_000_000, { isPartial: true })).toBe(1)
})

it("sends machines home that turn out not to be needed", async () => {
  const lastRun = createLastRun({ workMs: { everything: 400_000 }, tasks: memoriesOf(3, 1000) })
  const { share, started, work } = openRun({ lastRun })
  await share(namesOf(3))

  expect(started.length).toBeGreaterThan(10)
  expect((await work(7)).tasks).not.toEqual([])
  expect(await work(0)).toMatchObject({ tasks: [], isFinished: true })
})

it("adds machines when there is more to do than expected", async () => {
  const lastRun = createLastRun({ workMs: { everything: 1000 }, tasks: memoriesOf(500, 1000) })
  const { share, started, prepare } = openRun({ lastRun })
  await prepare()

  expect(started).toEqual([0])

  await share(namesOf(500))

  expect(started.length).toBeGreaterThan(20)
  expect(new Set(started).size).toBe(started.length)
})

it("still adds machines when a run is late, but not for the little that is left at the end", async () => {
  vi.useFakeTimers()

  try {
    const lastRun = createLastRun({ workMs: { everything: 1000 }, tasks: memoriesOf(100, 100) })
    const { share, started, work } = openRun({ lastRun, targetMs: 10_000 })
    await share(namesOf(100))
    const { tasks } = await work(0)
    const before = started.length
    // Each task takes a hundred times as long as last time.
    vi.advanceTimersByTime(20_000)
    await work(0, [[tasks[0]!.id, "done", { ms: 10_000 }]])

    expect(started.length).toBeGreaterThan(before + 10)
  } finally {
    vi.useRealTimers()
  }
})

it("starts more machines for a project whose pages take long for their first story", async () => {
  const everything = { workMs: { everything: 200_000 } }
  const usual = openRun({ lastRun: createLastRun({ ...everything, cold: [0] }) })
  const slow = openRun({ lastRun: createLastRun({ ...everything, cold: [12_000] }) })
  expect([usual, slow].map(({ coordinator }) => coordinator.machines())).toEqual([10, 18])
})

it("remembers how long a machine takes until its browser is open", async () => {
  vi.useFakeTimers()

  try {
    const { finished, prepare, sayReady, share, work } = openRun({ machines: 1 })
    await prepare()
    vi.advanceTimersByTime(25_000)
    await sayReady(0)
    await share(["button"])
    await work(0)
    await work(0, [[0, "done", { ms: 100 }]])

    expect(finished).toMatchObject([{ readyMs: 25_000 }])
  } finally {
    vi.useRealTimers()
  }
})

it("goes on with fewer pages each time that two machines with several have stopped", async () => {
  const { coordinator, readPlan, share, work } = openRun({ machines: 2, lastRun: createLastRun({ mostPages: 4 }) })
  await share(namesOf(40))
  const pages: (number | null)[] = []

  for (const machine of [0, 1, 2, 3, 4]) {
    pages.push((await readPlan(machine)).pages)

    // The first two work at the same time, so none of the stories is on both.
    if (machine > 0) {
      const crew = machine === 1 ? [0, 1] : [machine]
      await Promise.all(crew.map((member) => work(member, [], { pages: 4 })))
      crew.forEach((member) => coordinator.lose(String(member), "It had no memory left."))
    }
  }

  expect(pages.slice(0, 3)).toEqual([4, 4, 2])
  expect(pages.at(-1)).toBe(1)
  expect(coordinator.isOver()).toBe(false)
})

it("lets a machine with one page do a story that was on two that stopped, and doesn't blame it", async () => {
  const { coordinator, finished, readPlan, share, started, work } = openRun({
    machines: 1,
    lastRun: createLastRun({ mostPages: 4 })
  })

  await share(["button"])

  for (const machine of [0, 1]) {
    expect((await readPlan(machine)).pages).toBe(4)
    await work(machine)
    coordinator.lose(String(machine), "It had no memory left.")
  }

  expect((await readPlan(2)).pages).toBe(1)

  await work(2)
  await work(2, [[0, "done", { ms: 100 }]])

  expect(started).toEqual([0, 1, 2])
  expect(finished).toMatchObject([{ mostPages: 2 }])
})

it("loses only a few machines of a large farm to a story that stops each one", async () => {
  const lastRun = createLastRun({ workMs: { everything: 2_000_000 }, tasks: memoriesOf(1000, 2000), pages: 2 })
  const { coordinator, readPlan, share, started, work } = openRun({ lastRun })
  await share(namesOf(1000))
  const atFirst = started.length
  const lost = new Set<number>()
  const mine = new Map<number, WorkResponse["tasks"]>()
  const pagesOf = new Map<number, number>()

  for (let round = 0; round < 100 && !coordinator.isOver(); round += 1) {
    for (const machine of started.filter((number) => !lost.has(number))) {
      const pages = pagesOf.get(machine) ?? (await readPlan(machine)).pages ?? 2
      pagesOf.set(machine, pages)
      const [done, ...rest] = mine.get(machine) ?? []
      const answers = done ? [[done.id, "done", { ms: 2000 }] satisfies [number, string, TaskReport]] : []
      const { tasks } = await work(machine, answers, { pages, isAhead: rest.length > 0 })
      const next = [...rest, ...tasks]
      mine.set(machine, next)

      if (next.slice(0, pages).some(({ text }) => text === "task 300")) {
        lost.add(machine)
        coordinator.lose(String(machine), "It had no memory left.")
      }
    }
  }

  expect(atFirst).toBeGreaterThan(50)
  expect(coordinator.isOver()).toBe(true)
  expect(lost.size).toBe(5)
})

it("keeps the number of pages when the cloud stops a single machine", async () => {
  const { coordinator, finished, readPlan, share, work } = openRun({ machines: 1 })
  await share(["button"])
  await readPlan(0)
  await work(0)
  coordinator.lose("0", "Its host has restarted.")
  await work(1)
  await work(1, [[0, "done", { ms: 100 }]])

  expect(finished).toMatchObject([{ mostPages: null }])
})

it("keeps the number of pages when a machine that isn't needed goes home", async () => {
  const lastRun = createLastRun({ workMs: { everything: 400_000 }, tasks: memoriesOf(3, 1000) })
  const { coordinator, finished, readPlan, share, work } = openRun({ lastRun })
  await Promise.all([readPlan(0), readPlan(1)])
  await share(["task 0"])
  await work(0)
  await work(1)
  coordinator.lose("1", "It has stopped.")
  await work(0, [[0, "done", { ms: 100 }]])

  expect(finished).toMatchObject([{ mostPages: null }])
})

it("goes on when many machines can't start that it doesn't need", async () => {
  const lastRun = createLastRun({ workMs: { everything: 2_000_000 }, tasks: memoriesOf(3, 1000) })
  const { coordinator, share, started, work } = openRun({ lastRun })
  await share(namesOf(3))
  const kept = started.at(-1)!
  started.slice(0, -1).forEach((machine) => coordinator.lose(String(machine), "There is no room for it."))

  expect(started.length).toBeGreaterThan(20)
  expect((await work(kept)).tasks).not.toEqual([])
})

it("doesn't ask for far more machines after a run whose Storybook took very long to arrive", () => {
  const lastRun = createLastRun({ workMs: { everything: 400_000 } })
  const countFor = (spentMs: number) => openRun({ lastRun: { ...lastRun, spentMs } }).coordinator.machines()

  expect(countFor(60_000)).toBeLessThan(countFor(1000) * 3)
})

it("doesn't replace machines forever that take more pages by themselves and then stop", async () => {
  const { coordinator, readPlan, share, started, work } = openRun({ machines: 1 })
  await share(["button"])

  for (const machine of started) {
    await readPlan(machine)
    await work(machine, [], { pages: 4 })
    coordinator.lose(String(machine), "It had no memory left.")
  }

  expect(coordinator.isOver()).toBe(true)
  expect(started.length).toBeLessThan(10)
})

it("plans with the time that is left when the Storybook arrives", async () => {
  const lastRun = createLastRun({ workMs: { everything: 400_000 } })
  const countFor = (spentMs: number) => openRun({ lastRun: { ...lastRun, spentMs } }).coordinator.machines()

  expect(countFor(15_000)).toBeGreaterThan(countFor(1000) * 1.5)

  const { coordinator, finished, work } = openRun({ machines: 1 })
  const body = JSON.stringify({ ...PREPARATION, spentMs: 15_000 })
  await coordinator.answerClient(new Request("http://farm/preparation", { method: "PUT", body }))
  const batch: TaskBatch = { from: 0, tasks: [{ name: "button", text: "button" }], isLast: true }
  const tasks = await compressText(JSON.stringify(batch))
  await coordinator.answerClient(new Request("http://farm/tasks", { method: "PUT", body: tasks }))
  await work(0)
  await work(0, [[0, "done", { ms: 100 }]])

  expect(finished).toMatchObject([{ spentMs: 15_000 }])
})

it("remembers how many pages a machine had on average, not how many there were in the end", async () => {
  vi.useFakeTimers()

  try {
    const { finished, share, work } = openRun({ machines: 1 })
    await share(["button", "menu"])
    const { tasks } = await work(0)
    vi.advanceTimersByTime(4000)
    await work(0, [], { pages: 4, isAhead: true })
    vi.advanceTimersByTime(2000)
    await work(
      0,
      tasks.map(({ id }) => [id, "done", { ms: 3000 }]),
      { pages: 4 }
    )

    expect(finished).toMatchObject([{ pages: 2, mostPages: null }])
  } finally {
    vi.useRealTimers()
  }
})

it("replaces a machine that stops", async () => {
  const { coordinator, share, started, work } = openRun({ machines: 1 })
  await share(["button"])
  await work(0)
  coordinator.lose("0", "It had no memory left.")

  expect(started).toEqual([0, 1])
  expect((await work(1)).tasks).toEqual([{ id: 0, text: "button" }])
})

it("replaces the last machine that works when it stops after all others went home", async () => {
  const lastRun = createLastRun({ workMs: { everything: 400_000 }, tasks: memoriesOf(1, 1000) })
  const { coordinator, share, started, work } = openRun({ lastRun })
  await share(namesOf(1))
  const [last, ...others] = [...started]
  await work(last!)

  for (const machine of others) {
    expect(await work(machine)).toMatchObject({ tasks: [], isFinished: true })
    // A cloud also says so when a machine has simply gone home.
    coordinator.lose(String(machine), "It has ended.")
  }

  expect(started).toHaveLength(others.length + 1)
  coordinator.lose(String(last), "It has ended.")

  expect(started).toHaveLength(others.length + 2)
  expect((await work(started.at(-1)!)).tasks).toEqual([{ id: 0, text: "task 0" }])
})

it("replaces a machine that hangs without a word, and tells the cloud to stop it", async () => {
  vi.useFakeTimers()

  try {
    const { coordinator, sayAlive, share, silent, started, work } = openRun({ machines: 2 })
    await share(namesOf(2))
    await Promise.all([work(0), work(1)])

    // The other one is only slow.
    for (let seconds = 0; seconds < 30; seconds += 5) {
      vi.advanceTimersByTime(5000)
      await sayAlive(1)
      await coordinator.answerClient(new Request("http://farm/alive", { method: "POST" }))
    }

    expect(silent).toEqual([0])
    expect(started).toEqual([0, 1, 2])
    expect((await work(2)).tasks).toContainEqual({ id: 0, text: "task 0" })
  } finally {
    vi.useRealTimers()
  }
})

it("leaves the machines alone once the run is over", async () => {
  vi.useFakeTimers()

  try {
    const { coordinator, share, silent, work } = openRun({ machines: 1 })
    await share(["button"])
    await work(0)
    await work(0, [[0, "done", { ms: 100 }]])
    vi.advanceTimersByTime(60_000)
    await coordinator.answerClient(new Request("http://farm/alive", { method: "POST" }))

    expect(silent).toEqual([])
  } finally {
    vi.useRealTimers()
  }
})

it("starts with the first tasks before it knows all of them", async () => {
  const { coordinator, finished, share, work } = openRun({ machines: 1 })
  await share(["button"], { isLast: false })
  expect((await work(0)).tasks).toEqual([{ id: 0, text: "button" }])
  const next = work(0, [[0, "done", { ms: 100 }]])

  expect(coordinator.isOver()).toBe(false)

  // The second time, the answer to the first one got lost.
  await share(["card"], { from: 1 })
  await share(["card"], { from: 1 })

  expect((await next).tasks).toEqual([{ id: 1, text: "card" }])
  expect(await work(0, [[1, "done", { ms: 100 }]])).toMatchObject({ tasks: [], isFinished: true })
  expect(finished).toMatchObject([{ tasks: { button: { ms: 100 }, card: { ms: 100 } } }])
})

it("ends when no more tasks come after all others are done", async () => {
  const { coordinator, finished, share, work } = openRun({ machines: 1 })
  await share(["button"], { isLast: false })
  await work(0)
  const next = work(0, [[0, "done", { ms: 100 }]])
  await share([], { from: 1 })

  expect(await next).toMatchObject({ tasks: [], isFinished: true })
  expect(coordinator.isOver()).toBe(true)
  expect(finished).toHaveLength(1)
})

it("keeps machines that the first tasks don't need until it knows all of them", async () => {
  // A run that has less time left needs more machines, so all three get the same.
  vi.useFakeTimers({ toFake: ["Date"] })

  try {
    const names = namesOf(400)
    const lastRun = createLastRun({ workMs: { everything: 400_000 }, tasks: memoriesOf(400, 1000) })

    const openInParts = async () => {
      const run = openRun({ lastRun })
      await run.share(names.slice(0, 3), { isLast: false })
      const answers = Promise.all(run.started.map((machine) => run.work(machine)))

      return { ...run, answers, before: run.started.length }
    }

    const atOnce = openRun({ lastRun })
    await atOnce.share(names)
    const large = await openInParts()
    await large.share(names.slice(3), { from: 3 })
    const small = await openInParts()
    await small.share([], { from: 3 })

    expect(large.before).toBeGreaterThan(10)
    expect((await large.answers).every(({ tasks }) => tasks.length > 0)).toBe(true)
    // Those that waited count as well, so it starts no more than it would have with all tasks at once.
    expect(large.started.length).toBeLessThanOrEqual(atOnce.started.length)
    expect((await small.answers).filter(({ isFinished }) => isFinished).length).toBeGreaterThan(10)
  } finally {
    vi.useRealTimers()
  }
})

it("gives nothing more to a machine that has stopped, even if it had asked before", async () => {
  const { coordinator, share, work } = openRun({ machines: 1 })
  await share(["button"])
  await work(0)
  const question = work(0)
  coordinator.lose("0", "It had no memory left.")

  expect(await question).toMatchObject({ tasks: [], isFinished: true })
  expect(await work(0)).toMatchObject({ tasks: [], isFinished: true })
  expect((await work(1)).tasks).toEqual([{ id: 0, text: "button" }])
})

it.each([
  ["every machine stops", 0],
  ["one task stops every machine that does it", 1]
])("ends the run when %s", async (_name, tasks) => {
  const { coordinator, share, started, work, prepare } = openRun({ machines: 1 })
  await prepare()

  if (tasks > 0) {
    await share(namesOf(tasks))
  }

  for (const machine of started) {
    if (tasks > 0) {
      await work(machine)
    }

    coordinator.lose(String(machine), "It had no memory left.")
  }

  expect(coordinator.isOver()).toBe(true)
  expect(started.length).toBeLessThan(10)
})

it("gives a machine the same work again when the answer got lost on its way", async () => {
  const { share, work } = openRun({ machines: 1 })
  await share(["button", "card"])
  const lost = await work(0, [], { number: 100 })

  expect(lost.tasks).not.toEqual([])
  expect(await work(0, [], { number: 100 })).toEqual(lost)

  const answers = lost.tasks.map(({ id }): [number, string, { ms: number }] => [id, "done", { ms: 100 }])

  expect((await work(0, answers, { number: 101 })).isFinished).toBe(true)
})

it("keeps a browser's work together when a machine fails or another browser finishes early", async () => {
  const { coordinator, readPlan, share, started, work } = openRun({
    machines: 2,
    browserCounts: { chromium: 1, firefox: 1 }
  })

  await share([
    { name: "fox", browser: "firefox", text: "fox" },
    { name: "chrome", browser: "chromium", text: "chrome" }
  ])
  expect((await work(0)).tasks).toEqual([{ id: 1, text: "chrome" }])
  expect((await work(1)).tasks).toEqual([{ id: 0, text: "fox" }])
  expect((await work(0, [[1, "ok", { ms: 100 }]])).isFinished).toBe(true)
  coordinator.lose("1", "Stopped")
  expect(started).toEqual([0, 1, 2])
  expect((await readPlan(2)).browsers).toEqual(["firefox"])
  expect((await work(2)).tasks).toEqual([{ id: 0, text: "fox" }])
  expect((await work(2, [[0, "ok", { ms: 100 }]])).isFinished).toBe(true)
})

it("allocates extra machines to the largest browser workload and shares browsers within a tight cap", async () => {
  const browserCounts = { chromium: 24, firefox: 8, webkit: 8, edge: 8 }

  const allocations = async (machines: number) => {
    const run = openRun({ machines, browserCounts, lastRun: createLastRun({ workMs: { everything: 1_000_000 } }) })

    await run.prepare()

    return Promise.all(run.started.map(async (machine) => (await run.readPlan(machine)).browsers))
  }

  expect(await allocations(6)).toEqual([["chromium"], ["firefox"], ["webkit"], ["edge"], ["chromium"], ["chromium"]])
  expect(await allocations(2)).toEqual([["chromium"], ["firefox", "webkit", "edge"]])
})

it("adds capacity where the estimated time exceeds the target even when other browsers have spare machines", async () => {
  const { started, readPlan, share } = openRun({
    browserCounts: { chromium: 100, firefox: 10 },
    machines: 10,
    lastRun: createLastRun({ tasks: memoriesOf(10, 10000) })
  })

  await share(namesOf(10).map((name) => ({ name, browser: "firefox", text: name })))
  expect(started.length).toBeGreaterThan(5)
  expect((await readPlan(started.at(-1))).browsers).toEqual(["firefox"])
})

it("collects all browsers' measurements in canonical order even if Firefox starts first", async () => {
  const { prepare, sayReady, waitForMachine } = openRun({ browserCounts: { chromium: 2, firefox: 1 }, machines: 2 })

  const describe = (browser: "firefox" | "chromium"): MachineDescription => ({
    rendererId: "shared",
    workers: 2,
    environment: { browser, id: browser, os: "linux", browserVersion: "1" }
  })

  await prepare()
  await sayReady(1, describe("firefox"))
  const ready = waitForMachine()
  await sayReady(0, describe("chromium"))
  const description: MachineDescription = JSON.parse(await (await ready).json())
  expect(description.environment.browsers).toEqual([describe("chromium").environment, describe("firefox").environment])
})

it("starts machines only once after the upload even if the client polls early and retries preparation", async () => {
  const { started, waitForMachine, prepare, sayReady, coordinator } = openRun({ machines: 1, lastRun: createLastRun() })
  const ready = waitForMachine()
  const early = await coordinator.answerClient(new Request("http://farm/tasks", { method: "PUT" }))
  expect(early.status).toBe(409)
  expect(started).toEqual([])
  await Promise.all([prepare(), prepare()])
  expect(started).toEqual([0])
  await sayReady(0)
  expect((await ready).ok).toBe(true)
})
