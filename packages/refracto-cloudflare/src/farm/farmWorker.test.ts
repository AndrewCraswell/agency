import type { Container, DurableObjectState } from "cloudflare:workers"
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test"
import type { R2Bucket } from "../r2Binding.ts"
import { FarmMachine, FarmRun } from "./farmWorker.ts"

/** Cloudflare gives a Worker its own objects by name. Here, they are in this list. */
const { machines } = vi.hoisted(() => ({ machines: new Map<string, FarmMachine>() }))

vi.mock("cloudflare:workers", () => {
  class CloudObject<State, Environment> {
    ctx: State
    env: Environment

    constructor(ctx: State, env: Environment) {
      this.ctx = ctx
      this.env = env
    }
  }

  return {
    DurableObject: CloudObject,
    WorkerEntrypoint: CloudObject,
    exports: {
      FarmMachine: { getByName: (name: string) => machines.get(name) ?? createMachine(name) },
      FarmRun: { getByName: () => ({ lose: () => Promise.resolve() }) },
      FarmLink: () => ({})
    }
  }
})

const running = new Set<string>()

beforeEach(() => void vi.useFakeTimers())

afterEach(() => {
  vi.useRealTimers()
  machines.clear()
  running.clear()
})

/** What Cloudflare keeps for an object, even when it forgets the object itself. */
function createState(container?: Container): DurableObjectState {
  const saved = new Map<string, string>()

  return {
    ...(container && { container }),
    storage: {
      async get(key) {
        const text = saved.get(key)

        return text === undefined ? undefined : JSON.parse(text)
      },
      put: async (key, value) => void saved.set(key, JSON.stringify(value)),
      setAlarm: () => Promise.resolve(),
      deleteAlarm: () => Promise.resolve(),
      deleteAll: async () => saved.clear()
    },
    waitUntil: () => undefined
  }
}

/** A machine whose container needs a moment before it can start. */
function createMachine(name: string): FarmMachine {
  const container: Container = {
    images: {},
    get running() {
      return running.has(name)
    },
    start: () => void running.add(name),
    monitor: () => new Promise(() => undefined),
    destroy: async () => void running.delete(name),
    interceptOutboundHttp: () => new Promise((resolve) => setTimeout(resolve, 100))
  }

  const machine = new FarmMachine(createState(container), { BUCKET: bucket })
  machines.set(name, machine)

  return machine
}

/** Has the program of every run, and nothing else. */
const bucket: R2Bucket = {
  head: async (key) => (key.startsWith("files/") ? {} : null),
  get: () => Promise.resolve(null),
  put: () => Promise.resolve(null),
  list: () => Promise.resolve({ objects: [], truncated: false })
}

async function openRun() {
  const state = createState()
  const run = new FarmRun(state, { BUCKET: bucket })
  const plan = { machines: 10, targetMs: 30_000, isPartial: false }
  await run.start("1", { ...plan, project: "shop", program: "a".repeat(64) })

  return { run, state }
}

const close = (run: FarmRun) => run.fetch(new Request("http://farm/runs/1/close", { method: "POST" }))

it("stops machines that were still starting when their run was closed", async () => {
  const { run } = await openRun()
  await vi.advanceTimersByTimeAsync(50)
  await close(run)
  await vi.advanceTimersByTimeAsync(60_000)

  expect(machines.size).toBeGreaterThan(0)
  expect(running.size).toBe(0)
})

it("starts no machine for a run that is closed", async () => {
  const { run } = await openRun()
  await close(run)
  void run.fetch(new Request("http://farm/runs/1/machine"))
  await vi.advanceTimersByTimeAsync(60_000)
  run.lose(0, "It stopped.")
  await vi.advanceTimersByTimeAsync(60_000)

  expect(running.size).toBe(0)
})

it("keeps the results while the computer that started the run is out of reach, and then lets go", async () => {
  const { run } = await openRun()
  await vi.advanceTimersByTimeAsync(60_000)
  // Cloudflare forgets an object that has no timer.
  const timers = [vi.getTimerCount()]
  await vi.advanceTimersByTimeAsync(60_000)
  timers.push(vi.getTimerCount())

  expect(timers).toEqual([1, 0])

  const { run: closed } = await openRun()
  await close(closed)
  await vi.advanceTimersByTimeAsync(1000)

  expect(vi.getTimerCount()).toBe(0)
  await close(run)
})

it("stops the machines of a run that it has forgotten", async () => {
  const { state } = await openRun()
  await vi.advanceTimersByTimeAsync(1000)

  expect(running.size).toBeGreaterThan(0)

  await new FarmRun(state, { BUCKET: bucket }).alarm()

  expect(running.size).toBe(0)
})
