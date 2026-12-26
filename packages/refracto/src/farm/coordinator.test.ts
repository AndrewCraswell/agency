import { expect, it, vi } from "vite-plus/test"
import { compressText } from "./compressedText.ts"
import {
  createCoordinator,
  type Coordinator,
  type LastRun,
  type RunPlan,
  type WorkRequest,
  type WorkResponse
} from "./coordinator.ts"

const PREPARATION = { files: "the Storybook", settings: "the settings" }

const createLastRun = (changes: Partial<LastRun> = {}): LastRun => ({
  preparation: PREPARATION,
  waitedMs: 0,
  tasks: {},
  workMs: {},
  pages: 1,
  ...changes
})

/** A run with machines that a test plays itself. `started` has every machine that was ever needed. */
function openRun({ lastRun = null, ...plan }: Partial<RunPlan> & { lastRun?: LastRun | null } = {}) {
  const finished: LastRun[] = []
  const started: number[] = []

  const coordinator: Coordinator = createCoordinator({
    plan: { targetMs: 30_000, machines: 100, isPartial: false, ...plan },
    lastRun,
    onFinished: (run) => finished.push(run),
    onNeeded: (machines) => started.push(...machines)
  })

  let requests = 0

  const ask = (method: string, path: string, body?: BodyInit) =>
    new Request(`http://farm${path}`, { method, body: body ?? null })

  return {
    coordinator,
    finished,
    started,
    async share(this: void, tasks: readonly string[]) {
      await coordinator.answerClient(ask("PUT", "/preparation", JSON.stringify(PREPARATION)))
      const named = tasks.map((name) => ({ name, text: name }))
      await coordinator.answerClient(ask("PUT", "/tasks", await compressText(JSON.stringify(named))))
    },
    async work(
      this: void,
      machine: number,
      answers: [id: number, text: string, memory: { ms: number; isFirst?: boolean }][] = [],
      {
        number = (requests += 1),
        pages = 1,
        isAhead = false,
        isWarmUpUseless = false
      }: Partial<Omit<WorkRequest, "answers">> = {}
    ) {
      const body = JSON.stringify({ number, answers, isAhead, isWarmUpUseless, pages } satisfies WorkRequest)
      const response = await coordinator.answerMachine(String(machine), ask("POST", "/work", body))
      const work: WorkResponse = await response.json()

      return work
    },
    readLastPreparation: () => coordinator.answerMachine("0", ask("GET", "/last-preparation"))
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

  expect(await (await second.readLastPreparation()).json()).toEqual(PREPARATION)
  expect(first.finished).toMatchObject([{ workMs: { everything: 1000 } }])
  expect(second.finished).toMatchObject([{ tasks: { button: { ms: 200 }, card: { ms: 900 } } }])
})

it("starts more machines for more work, and never more than allowed", () => {
  const countFor = (workMs: number, plan: Partial<RunPlan> = {}) =>
    openRun({ ...plan, lastRun: createLastRun({ workMs: { everything: workMs, changes: 1000 } }) }).started.length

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
  expect(await work(0)).toEqual({ tasks: [], isFinished: true })
})

it("adds machines when there is more to do than expected", async () => {
  const lastRun = createLastRun({ workMs: { everything: 1000 }, tasks: memoriesOf(500, 1000) })
  const { share, started } = openRun({ lastRun })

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
  const usual = openRun({ lastRun: createLastRun({ ...everything, startMs: 0 }) })
  const slow = openRun({ lastRun: createLastRun({ ...everything, startMs: 12_000 }) })

  expect(usual.started.length).toBe(10)
  expect(slow.started.length).toBe(18)
})

it("goes without a warm-up for some runs after a useless one, and then tries again", async () => {
  const run = async (lastRun: LastRun, isWarmUpUseless = false) => {
    const { finished, readLastPreparation, share, work } = openRun({ machines: 1, lastRun })
    const { status } = await readLastPreparation()
    await share(["button"])
    const { tasks } = await work(0, [], { isWarmUpUseless })
    await work(0, [[tasks[0]!.id, "done", { ms: 20_000, isFirst: true }]], { isWarmUpUseless })

    return { lastRun: finished[0]!, isWarm: status === 200 }
  }

  const useless = await run(createLastRun({ startMs: 20_000 }), true)
  const after = await run(useless.lastRun)
  const later = await run({ ...after.lastRun, runsWithoutWarmUp: 0 })

  expect([useless, after, later].map(({ isWarm }) => isWarm)).toEqual([true, false, true])
  expect([useless, after].map(({ lastRun }) => lastRun.runsWithoutWarmUp)).toEqual([10, 9])
})

it("remembers how many pages were at work, not how many there were in the end", async () => {
  vi.useFakeTimers()

  try {
    const { finished, share, work } = openRun({ machines: 1 })
    await share(["button", "menu"])
    const { tasks } = await work(0)
    vi.advanceTimersByTime(4000)
    await work(0, [], { pages: 4, isAhead: true })
    await work(
      0,
      tasks.map(({ id }) => [id, "done", { ms: 3000 }])
    )

    expect(finished).toMatchObject([{ pages: 1.5 }])
  } finally {
    vi.useRealTimers()
  }
})

it("remembers how much longer pages took for their first story", async () => {
  const { finished, share, work } = openRun({ machines: 1 })
  await share(["button", "menu"])
  const { tasks } = await work(0)
  await work(0, [
    [tasks[0]!.id, "done", { ms: 12_000, isFirst: true }],
    [tasks[1]!.id, "done", { ms: 2000 }]
  ])

  expect(finished).toMatchObject([{ startMs: 10_000 }])
})

it("doesn't take a slow story that comes first for a slow start", async () => {
  const lastRun = createLastRun({ tasks: { ...memoriesOf(4, 100), tour: { ms: 25_000 } } })
  const { finished, share, work } = openRun({ machines: 1, lastRun })
  await share([...namesOf(4), "tour"])
  const order: string[] = []
  let next = await work(0)

  while (!next.isFinished) {
    const answers = next.tasks.map(({ id, text }): [number, string, { ms: number; isFirst: boolean }] => {
      order.push(text)

      return [id, "done", { ms: text === "tour" ? 25_000 : 100, isFirst: order.length === 1 }]
    })

    next = await work(0, answers)
  }

  expect(order[0]).toBe("tour")
  expect(finished).toMatchObject([{ startMs: 0 }])
})

it("replaces a machine that stops", async () => {
  const { coordinator, share, started, work } = openRun({ machines: 1 })
  await share(["button"])
  await work(0)
  coordinator.lose("0", "It had no memory left.")

  expect(started).toEqual([0, 1])
  expect((await work(1)).tasks).toEqual([{ id: 0, text: "button" }])
})

it("gives nothing more to a machine that has stopped, even if it had asked before", async () => {
  const { coordinator, share, work } = openRun({ machines: 1 })
  await share(["button"])
  await work(0)
  const question = work(0)
  coordinator.lose("0", "It had no memory left.")

  expect(await question).toEqual({ tasks: [], isFinished: true })
  expect(await work(0)).toEqual({ tasks: [], isFinished: true })
  expect((await work(1)).tasks).toEqual([{ id: 0, text: "button" }])
})

it.each([
  ["every machine stops", 0],
  ["one task stops every machine that does it", 1]
])("ends the run when %s", async (_name, tasks) => {
  const { coordinator, share, started, work } = openRun({ machines: 1 })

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
