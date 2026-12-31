import { createHash } from "node:crypto"
import type { Container, DurableObjectState } from "cloudflare:workers"
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { CAPTURE_SERVICE } from "../captureService.ts"
import { memoryBucket } from "../fixtures/memoryBucket.ts"
import type { R2Bucket } from "../r2Binding.ts"
import farm, { FarmLink, FarmMachine, FarmRun } from "./farmWorker.ts"

/** Cloudflare gives a Worker its own objects by name. Here, they are in these lists. */
const { machines, runs } = vi.hoisted(() => ({
  machines: new Map<string, FarmMachine>(),
  runs: new Map<string, FarmRun>()
}))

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
      FarmRun: { getByName: (name: string) => runs.get(name) ?? createRun(name) },
      FarmLink: () => ({})
    }
  }
})

const running = new Set<string>()

beforeEach(() => void vi.useFakeTimers())

afterEach(() => {
  vi.useRealTimers()
  machines.clear()
  runs.clear()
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
  head: async (key) => (key.startsWith("contoso/shop/files/") ? {} : null),
  get: () => Promise.resolve(null),
  put: () => Promise.resolve(null),
  list: () => Promise.resolve({ objects: [], truncated: false }),
  delete: () => Promise.resolve()
}

const SHOP = { organization: "contoso", project: "shop" }

function createRun(name: string): FarmRun {
  const run = new FarmRun(createState(), { BUCKET: bucket })
  runs.set(name, run)

  return run
}

async function openRun() {
  const state = createState()
  const run = new FarmRun(state, { BUCKET: bucket })
  const plan = { machines: 10, targetMs: 30_000, isPartial: false }
  await run.start("1", SHOP, { ...plan, program: "a".repeat(64) })

  return { run, state }
}

async function finishUpload(run: FarmRun) {
  const response = await run.fetch(
    new Request("http://farm/runs/1/preparation", {
      method: "PUT",
      body: JSON.stringify({ files: "b".repeat(64), later: "c".repeat(64), settings: "{}" })
    })
  )

  expect(response.ok).toBe(true)
}

const close = (run: FarmRun) => run.fetch(new Request("http://farm/runs/1/close", { method: "POST" }))

it("leaves the farm idle until the Storybook upload succeeds", async () => {
  const { run } = await openRun()
  await vi.advanceTimersByTimeAsync(30_000)
  expect(machines.size).toBe(0)
  await finishUpload(run)
  await vi.advanceTimersByTimeAsync(1_000)
  expect(running.size).toBeGreaterThan(0)
  await close(run)
  expect(running.size).toBe(0)
})

it("stops machines that were still starting when their run was closed", async () => {
  const { run } = await openRun()
  await finishUpload(run)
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
  const { run, state } = await openRun()
  await finishUpload(run)
  await vi.advanceTimersByTimeAsync(1000)

  expect(running.size).toBeGreaterThan(0)

  await new FarmRun(state, { BUCKET: bucket }).alarm()

  expect(running.size).toBe(0)
})

describe("two organizations on one farm", () => {
  const hash = createHash("sha256").update("a picture").digest("hex")

  /** Both have the farm's key here, so only the project in the address tells them apart. */
  function openFarm() {
    const environment = { BUCKET: memoryBucket(), KEY: "secret", PROJECTS: "contoso/shop, fabrikam/rival" }

    const ask = (path: string, init: RequestInit = {}) =>
      farm.fetch(
        new Request(`https://farm.example.com${path}`, { ...init, headers: { authorization: "Bearer secret" } }),
        environment
      )

    return { ask, environment }
  }

  it("keeps the files of each apart, also from the machines", async () => {
    const { ask, environment } = openFarm()
    const file = `/objects/images/${hash}.png`

    expect((await ask(`/contoso/shop${file}`, { method: "PUT", body: "a picture" })).status).toBe(204)
    expect((await ask(`/contoso/shop${file}`)).status).toBe(200)
    expect((await ask(`/fabrikam/rival${file}`)).status).toBe(404)

    const askAsMachine = (place: typeof SHOP) =>
      new FarmLink({ props: { run: "1", index: 0, place } }, environment).fetch(
        new Request(`http://farm.refracto${file}`)
      )

    expect((await askAsMachine(SHOP)).status).toBe(200)
    expect((await askAsMachine({ organization: "fabrikam", project: "rival" })).status).toBe(404)
  })

  it("finds a run only in its own project", async () => {
    const { ask } = openFarm()
    const plan = { machines: 1, targetMs: 30_000, isPartial: false, program: "a".repeat(64) }

    const { id }: { id: string } = await (
      await ask("/contoso/shop/runs", { method: "POST", body: JSON.stringify(plan) })
    ).json()

    expect((await ask(`/contoso/shop/runs/${id}/alive`, { method: "POST" })).ok).toBe(true)
    expect((await ask(`/fabrikam/rival/runs/${id}/alive`, { method: "POST" })).status).toBe(410)
    await ask(`/contoso/shop/runs/${id}/close`, { method: "POST" })
  })

  it("answers nobody for a project that isn't in its list", async () => {
    const { ask, environment } = openFarm()

    expect((await ask(`/fabrikam/shop/objects/images/${hash}.png`)).status).toBe(401)
    expect((await ask(`/objects/images/${hash}.png`)).status).toBe(401)
    expect((await farm.fetch(new Request("https://farm.example.com/"), { ...environment, PROJECTS: "" })).status).toBe(
      503
    )
  })

  it("says what it is to everyone, so that a dashboard can find it", async () => {
    const { environment } = openFarm()

    const answers = await Promise.all(
      [environment, { ...environment, PROJECTS: "" }].map((settings) =>
        farm.fetch(new Request("https://farm.example.com"), settings)
      )
    )

    expect(answers.map(({ headers }) => Object.fromEntries(headers))).toEqual([
      expect.objectContaining(CAPTURE_SERVICE),
      expect.objectContaining(CAPTURE_SERVICE)
    ])
  })
})
