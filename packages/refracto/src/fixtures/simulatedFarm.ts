import { sumBy } from "es-toolkit"
import { vi } from "vite-plus/test"
import { compressText } from "../farm/compressedText.ts"
import { createCoordinator, MACHINE_SIGN_MS, type Arrival, type LastRun, type TaskBatch } from "../farm/coordinator.ts"
import { createExtraPages } from "../farm/extraPages.ts"
import { connectToRun } from "../farm/machineLink.ts"
import type { Room } from "../farm/room.ts"
import type { NamedTask, PageBefore, Task } from "../farm/taskQueue.ts"
import { createWarmUp } from "../farm/warmUp.ts"
import type { startFakeClock } from "./fakeClock.ts"

/** What a project is like for a farm. Times are those of a machine of the usual speed with nothing else to do. */
export interface ProjectKind {
  stories: number
  storyMs: number
  /** How much stories differ. With 0.4, one in six takes at least 1.5 times as long. */
  storySpread?: number
  /** Some stories that take much longer. */
  long?: { count: number; ms: number }
  /** How much longer a page needs for its first story. */
  startMs: number
  /** Which share of a machine's processors one page keeps busy. */
  load: number
  /** How much memory a page needs, in GB. */
  memory?: number
  /** Which share of the code is new in each build. A warm-up doesn't help with that. */
  newCode?: number
  /** Which share of the stories a later run captures. */
  changed?: number
  /** How many times as many stories each run has as the one before. */
  growth?: number
  /** Whether nobody ever approves a picture. Each one is captured twice then. */
  isNeverApproved?: boolean
  /** How much a story's time changes from run to run. */
  noise?: number
  /** How long it takes until the farm has the finished Storybook. */
  sendMs?: number
  /** How long a machine takes until its browser is open. */
  bootMs?: number
  /** How much the speed of machines differs. */
  machineSpread?: number
  /** How many machines can be fully busy at once. When more are, all get slower, because they share a cloud's processors. */
  busyMachines?: number
  targetMs?: number
}

export interface SimulatedRun {
  /** From the finished Storybook to the last picture. */
  ms: number
  machines: number
  /** How long all machines together were there. */
  machineMs: number
  captured: number
}

/** How long building the Storybook takes. */
const BUILD_MS = 45_000

/** How long a message between a machine and the farm takes. */
const MESSAGE_MS = 25

/** From this share on, pages slow each other down, because a cloud's processors work in pairs. */
const FULL_LOAD = 0.72

const MOST_PAGES = 4
const MACHINE_MEMORY = 4
const BROWSER_MEMORY = 0.5
const NEW_FACTOR = 1.7

/** How long a page needs to load a story's code when it already has all that the stories share. */
const RELOAD_MS = 150

/** How long a page works at once. After that, it can have become slower because of the other pages. */
const STEP_MS = 400

/**
 * Runs a made-up project on a made-up farm, several times in a row. Everything that decides something is real: the coordinator,
 * a machine's connection to it, its warm-up, and when it adds pages. Only the time that things take is made up, so a minute
 * on 100 machines takes a second.
 */
export async function simulateRuns(
  clock: ReturnType<typeof startFakeClock>,
  kind: ProjectKind,
  { runs, seed }: { runs: number; seed: number }
): Promise<SimulatedRun[]> {
  const random = createRandom(seed)
  const results: SimulatedRun[] = []
  let lastRun: LastRun | null = null
  const stories: Story[] = []

  for (let run = 0; run < runs; run += 1) {
    const count = Math.round(kind.stories * (kind.growth ?? 1) ** run)
    stories.push(...createStories(kind, random, stories.length, count))
    const isPartial = run > 0 && kind.changed !== undefined
    const captured = isPartial ? stories.filter(() => random.next() < kind.changed!) : stories

    const { finished, ...result }: Awaited<ReturnType<typeof simulateRun>> = await simulateRun(clock, {
      kind,
      lastRun,
      random,
      stories: captured,
      isPartial
    })

    lastRun = finished
    results.push(result)
  }

  return results
}

interface Story {
  name: string
  ms: number
}

type Random = ReturnType<typeof createRandom>

async function simulateRun(
  clock: ReturnType<typeof startFakeClock>,
  options: { kind: ProjectKind; lastRun: LastRun | null; random: Random; stories: Story[]; isPartial: boolean }
) {
  const { kind, lastRun, isPartial, random, stories } = options
  const isNew = !lastRun || kind.isNeverApproved === true
  const spentMs = kind.sendMs ?? 500
  const captured = new Set<number>()
  const alive = new Set<string>()
  const started = new Map<string, number>()
  let machineMs = 0
  let finished: LastRun | null = null
  let finishedAt = 0
  let preparedAt = Infinity
  const building = Promise.withResolvers<void>()
  const cloud = { load: 0 }

  const coordinator = createCoordinator({
    plan: { machines: 200, targetMs: kind.targetMs ?? 30_000, isPartial },
    lastRun,
    onFinished: (run) => {
      finished = run
      finishedAt = Date.now()
    },
    onNeeded: (machines) => machines.forEach((machine) => startMachine(String(machine)))
  })

  function stop(machine: string) {
    if (alive.delete(machine)) {
      machineMs += Date.now() - started.get(machine)!
    }
  }

  function startMachine(machine: string) {
    alive.add(machine)
    started.set(machine, Date.now())

    void simulateMachine({
      kind,
      cloud,
      random,
      isNew,
      isStopped: () => !alive.has(machine),
      isPrepared: () => Date.now() >= preparedAt,
      building: building.promise,
      onCaptured: (id) => captured.add(id),
      async send(path, request) {
        await sleep(MESSAGE_MS)
        const response = await coordinator.answerMachine(machine, new Request(`http://farm${path}`, request))
        await sleep(MESSAGE_MS)

        return response
      },
      stop: (reason) => {
        stop(machine)
        // A cloud also says so when a machine has simply gone home.
        coordinator.lose(machine, reason)
      }
    })
  }

  const put = async (path: string, body: BodyInit) =>
    coordinator.answerClient(new Request(`http://farm${path}`, { method: "PUT", body }))

  const builtAt = Date.now() + BUILD_MS
  setTimeout(() => undefined, BUILD_MS)
  await clock.runUntil(() => Date.now() >= builtAt)
  // Compressing takes real time, so the made-up time stands still meanwhile.
  preparedAt = Date.now()
  await put(
    "/preparation",
    JSON.stringify({ files: "a", later: "source maps", settings: "{}", spentMs } satisfies Arrival)
  )
  building.resolve()
  const tasks = stories.map(({ name, ms }): NamedTask => ({ name, text: String(ms), isNew }))
  await put("/tasks", await compressText(JSON.stringify({ from: 0, tasks, isLast: true } satisfies TaskBatch)))
  await clock.runUntil(() => coordinator.isOver())
  const machines = started.size
  // The machines leave on their own once they have asked for more.
  await clock.runUntil(() => alive.size === 0)

  return { finished, ms: spentMs + finishedAt - preparedAt, machines, machineMs, captured: captured.size }
}

const connections = new Map<string, (path: string, request?: RequestInit) => Promise<Response>>()

/** Does what `machine.ts` does, without a browser. */
async function simulateMachine(options: {
  kind: ProjectKind
  /** How much all machines have to do, where 1 is one that is fully busy. */
  cloud: { load: number }
  random: Random
  isNew: boolean
  isStopped(this: void): boolean
  isPrepared(this: void): boolean
  building: Promise<void>
  send(this: void, path: string, request?: RequestInit): Promise<Response>
  onCaptured(this: void, id: number): void
  stop(this: void, reason: string): void
}): Promise<void> {
  const { building, cloud, isNew, isPrepared, isStopped, kind, onCaptured, random, send, stop } = options
  const { busyMachines = Infinity, load, memory = 0.4, newCode = 0.1, startMs } = kind
  const slowness = random.spread(kind.machineSpread ?? 0.18)
  const address = `http://machine-${connections.size}`
  connections.set(address, send)
  vi.stubGlobal("fetch", async (url: URL, request?: RequestInit) => connections.get(url.origin)!(url.pathname, request))

  let busy = 0
  let worked = 0
  let measuredAt = Date.now()
  const opened = new Set<number>()

  const loadNow = () => Math.min(1, busy * load)

  function measure(): Room {
    worked += loadNow() * (Date.now() - measuredAt)
    measuredAt = Date.now()

    return {
      worked,
      all: measuredAt,
      freeMemory: Math.max(0, MACHINE_MEMORY - BROWSER_MEMORY - opened.size * memory)
    }
  }

  const pages = createExtraPages({ usual: MOST_PAGES / 2, most: MOST_PAGES, measure })
  const run = connectToRun(address, { onTasks: () => undefined, pages: () => pages.count() })

  async function sayAlive() {
    while (!isStopped()) {
      await sleep(MACHINE_SIGN_MS)
      await run.sayAlive()
    }
  }

  void sayAlive()

  function changeBusy(by: number) {
    measure()
    cloud.load -= loadNow()
    busy += by
    cloud.load += loadNow()
  }

  /** Keeps a page busy. It takes longer while the others are busy too. */
  async function work(page: number, ms: number, isOver = () => false): Promise<void> {
    changeBusy(1)
    opened.add(page)

    for (let left = ms * slowness; left > 0 && !isOver() && !isStopped(); left -= STEP_MS) {
      await sleep(
        Math.min(left, STEP_MS) * Math.max(1, (busy * load) / FULL_LOAD) * Math.max(1, cloud.load / busyMachines)
      )

      if (BROWSER_MEMORY + opened.size * memory > MACHINE_MEMORY) {
        stop("It ran out of memory.")
      }
    }

    changeBusy(-1)
  }

  await sleep((kind.bootMs ?? 4000) * random.spread(0.15))
  const plan = (await run.readPlan())!
  pages.limitTo(plan.pages ?? MOST_PAGES)
  await run.sayReady("{}")
  const warmedUp = new Set<number>()
  let warmUp: { coldMs: number | null } | null = null

  if (plan.last && !isPrepared()) {
    const stories = createWarmUp({
      stories: Array.from({ length: 32 }, () => kind.storyMs),
      sure: pages.count(),
      idle: pages.idle,
      runMs: plan.runMs,
      isOver: building,
      measure
    })

    let isGivenUp = false

    void building.then(async () => {
      if (newCode <= 0.5) {
        await sleep(plan.coldMs ?? stories.ageMs())
      }

      isGivenUp = true
    })

    await Promise.all(
      Array.from({ length: MOST_PAGES }, async (_value, page) => {
        for (let ms = await stories.next(page); ms !== null && !isGivenUp; ms = await stories.next(page)) {
          await work(page, ms + (warmedUp.has(page) ? 0 : startMs), () => isGivenUp)
          warmedUp.add(page)
        }
      })
    )

    if (await stories.hasRoom()) {
      pages.add()
    }

    if (!isGivenUp) {
      await building
      warmUp = { coldMs: stories.startMs() }
    }
  }

  await run.waitForPreparation()
  pages.start(warmUp?.coldMs)

  async function capture(page: number, { id, text }: Task, isFirst: boolean) {
    const storyMs = Number(text) * random.spread(kind.noise ?? 0.1)
    const isWarm = warmUp !== null && warmedUp.has(page)
    const startedAt = Date.now()
    const coldMs = warmUp?.coldMs
    await work(page, RELOAD_MS + (isFirst ? startMs * (isWarm ? newCode : 1) : 0))
    const loadedAt = Date.now()
    await work(page, Math.max(0, storyMs * (isNew ? NEW_FACTOR : 1) - RELOAD_MS))

    if (isStopped()) {
      return
    }

    const ms = Date.now() - startedAt
    const before: PageBefore = { hadWarmUp: warmedUp.has(page), isWarm, ...(isWarm && coldMs && { coldMs }) }
    pages.review(ms, run.leftMs())
    onCaptured(id)
    run.answer(id, "", {
      isSaved: Promise.resolve(),
      report: {
        ms,
        isFirst,
        startMs: loadedAt - startedAt,
        nextMs: isNew ? ms - storyMs * (NEW_FACTOR - 1) : ms,
        ...(isFirst && { page: before })
      }
    })
  }

  await Promise.all(
    Array.from({ length: MOST_PAGES }, async (_value, page) => {
      let isFirst = true

      while (!isStopped()) {
        const task = (await pages.isWanted(page)) ? await run.next() : null

        if (!task) {
          pages.end()

          return
        }

        await capture(page, task, isFirst)
        isFirst = false
      }

      pages.end()
    })
  )

  stop("It has nothing left to do.")
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function createStories({ long, storyMs, storySpread = 0.4 }: ProjectKind, random: Random, from: number, to: number) {
  return Array.from({ length: to - from }, (_value, index): Story => {
    const isLong = long !== undefined && from + index < long.count

    return { name: `story-${from + index}`, ms: isLong ? long.ms : storyMs * random.spread(storySpread) }
  })
}

/** Always gives the same numbers for the same seed, so that a test can't fail by chance. */
function createRandom(seed: number) {
  let state = seed

  /** A number from 0 to 1. */
  function next(): number {
    state = (state * 48_271) % 2_147_483_647

    return state / 2_147_483_647
  }

  return {
    next,
    /** A factor around 1. Half of them are below. A larger `amount` makes them differ more. */
    spread(amount: number): number {
      return Math.exp(amount * (sumBy(Array.from({ length: 12 }, next), (value) => value) - 6))
    }
  }
}
