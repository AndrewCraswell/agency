import { answerObject } from "@better-apps/refracto/farm/answerObject"
import { createCoordinator, type Coordinator, type LastRun, type RunPlan } from "@better-apps/refracto/farm/coordinator"
import { waitForObject } from "@better-apps/refracto/farm/waitForObject"
import { hashBytes } from "@better-apps/refracto/hash"
import { DurableObject, exports as own, WorkerEntrypoint, type EntrypointStub } from "cloudflare:workers"
import { r2Binding, type R2Bucket } from "../r2Binding.ts"
import { createAccessCheck } from "./accessCheck.ts"
import { farmObjects } from "./farmObjects.ts"

/** What the Worker is connected to, and its settings. */
interface Environment {
  /** Where the pictures are. A dashboard can use the same bucket. */
  BUCKET: R2Bucket
  /** Lets a person's computer in. Without it, only workflows on GitHub can use the farm. It is a secret. */
  KEY?: string
  /** The repositories on GitHub whose workflows can use the farm, with a comma between them, such as `ada/shop`. */
  REPOSITORIES?: string
}

/** The most machines that one run gets. */
const MOST_MACHINES = 250

/**
 * What each machine has. Two pages always work at once, and up to four when the stories are light. A browser with four
 * needs less than 3 GB.
 */
const MACHINE = { vcpu: 4, memoryMib: 4096, diskMb: 4000 }

/** How long a machine takes to start and to warm up. Waiting costs little, because an idle processor is free. */
const GET_READY_MS = 14_000

/** No machine stays longer than this, whatever goes wrong. */
const MACHINE_LIMIT_MS = 30 * 60 * 1000

/** How often a run looks whether the computer that started it is still there. */
const CHECK_MS = 30_000

/**
 * Cloudflare forgets an object that has had no request and no timer for 10 seconds. A run is that quiet when its last picture
 * is done and the connection to the computer that started it breaks for a moment. A timer keeps the results until then.
 */
const STAY_AWAKE_MS = 5000

/** The image's name in the Worker's config. */
const IMAGE = "farm"

interface MachineProps {
  run: string
  index: number
}

interface RunRequest extends RunPlan {
  project: string
  program: string
}

interface MachineStart extends MachineProps {
  program: string
}

/** What a run needs to stop its machines, even when it has lost everything else. */
interface StartedMachines {
  run: string
  machines: readonly number[]
}

/** Where a run keeps that. */
const STARTED = "started"

type Named<Methods> = { getByName(name: string): Methods }

declare module "cloudflare:workers" {
  /** The classes that this file exports, by name. */
  export const exports: {
    FarmRun: Named<{
      start(id: string, request: RunRequest): Promise<number>
      close(): Promise<void>
      lose(index: number, reason: string): Promise<void>
      answerMachine(index: number, request: Request): Promise<Response>
      fetch(request: Request): Promise<Response>
    }>
    FarmMachine: Named<{ start(options: MachineStart): Promise<void>; stop(): Promise<void> }>
    FarmLink(options: { props: MachineProps }): EntrypointStub
  }
}

/** One run: hands the stories to its machines, and the results back. */
export class FarmRun extends DurableObject<Environment> {
  #id = ""
  #program = ""
  #coordinator: Coordinator | null = null
  /** The machines that have been told to start. */
  #started: number[] = []
  /** The ones that don't have to start yet. Null once they have. */
  #waiting: number[] | null = []
  #startsAt: ReturnType<typeof setTimeout> | undefined
  #awake: ReturnType<typeof setTimeout> | undefined
  /** From then on, no machine may start. */
  #isClosed = false

  /** Returns how many machines the run starts with. */
  async start(id: string, { program, project, ...plan }: RunRequest): Promise<number> {
    const objects = r2Binding(this.env.BUCKET)
    const lastKey = `last-runs/${hashBytes(project)}.json`
    const [last] = await Promise.all([objects.read(lastKey), this.ctx.storage.setAlarm(Date.now() + CHECK_MS)])

    const lastRun: LastRun | null = last && JSON.parse(new TextDecoder().decode(last.bytes))

    this.#id = id
    this.#program = program
    this.#coordinator = createCoordinator({
      plan,
      lastRun,
      onNeeded: (machines) => {
        if (this.#waiting) {
          this.#waiting.push(...machines)
        } else {
          this.#startMachines(machines)
        }
      },
      onFinished: (run) => {
        const bytes = new TextEncoder().encode(JSON.stringify(run))
        this.ctx.waitUntil(objects.write(lastKey, bytes, { contentType: "application/json" }))
      }
    })

    this.#stayAwake()

    // Machines cost money while they wait. If the Storybook comes sooner than last time, they start right then.
    this.#startsAt = setTimeout(() => this.#stopWaiting(), Math.max(0, (lastRun?.waitedMs ?? 0) - GET_READY_MS))

    return this.#coordinator.machines()
  }

  /** Lasts until the computer that started the run closes it, or hasn't been heard of for too long. */
  #stayAwake(): void {
    this.#awake = setTimeout(() => {
      if (!this.#coordinator?.isAbandoned()) {
        this.#stayAwake()
      }
    }, STAY_AWAKE_MS)
  }

  #stopWaiting(): void {
    const machines = this.#waiting ?? []
    this.#waiting = null
    this.#startMachines(machines)
  }

  #startMachines(machines: readonly number[]): void {
    if (this.#isClosed || machines.length === 0) {
      return
    }

    this.#started.push(...machines)
    const isSaved = this.ctx.storage.put<StartedMachines>(STARTED, { run: this.#id, machines: this.#started })

    // The first thing a machine needs is its program, which can still be on its way.
    const program = waitForObject(farmObjects(r2Binding(this.env.BUCKET)), `files/${this.#program}`)

    // The one who asks doesn't have to wait until each of them has been told.
    this.ctx.waitUntil(
      Promise.all(
        machines.map(async (index) => {
          try {
            await Promise.all([program, isSaved])

            if (this.#isClosed) {
              return
            }

            await this.#machine(this.#id, index).start({ run: this.#id, index, program: this.#program })
          } catch (error) {
            this.lose(index, String(error))
          }
        })
      )
    )
  }

  #machine(run: string, index: number) {
    return own.FarmMachine.getByName(`${run}/${index}`)
  }

  async close(): Promise<void> {
    this.#isClosed = true
    clearTimeout(this.#startsAt)
    const started = await this.ctx.storage.get<StartedMachines>(STARTED)

    // If one of them can't be stopped now, the alarm tries again.
    await Promise.all(started?.machines.map((index) => this.#machine(started.run, index).stop()) ?? [])
    await Promise.all([this.ctx.storage.deleteAlarm(), this.ctx.storage.deleteAll()])
  }

  lose(index: number, reason: string): void {
    this.#coordinator?.lose(String(index), reason)
  }

  async answerMachine(index: number, request: Request): Promise<Response> {
    if (!this.#coordinator) {
      return new Response(null, { status: 410 })
    }

    const response = await this.#coordinator.answerMachine(String(index), request)

    if (this.#coordinator.isOver() && !this.#isClosed) {
      this.ctx.waitUntil(this.close())
    }

    return response
  }

  /** Answers the computer that started the run. */
  async fetch(request: Request): Promise<Response> {
    if (!this.#coordinator) {
      return new Response("The farm has lost this run. Start it again.", { status: 410 })
    }

    if (request.method === "POST" && new URL(request.url).pathname.endsWith("/close")) {
      clearTimeout(this.#awake)
      await this.close()

      return new Response(null, { status: 204 })
    }

    // Only a run that has its Storybook asks for a machine.
    if (new URL(request.url).pathname.endsWith("/machine")) {
      this.#stopWaiting()
    }

    return this.#coordinator.answerClient(request)
  }

  async alarm(): Promise<void> {
    // Set first, so that a failure below isn't the last try.
    await this.ctx.storage.setAlarm(Date.now() + CHECK_MS)

    if (!this.#coordinator || this.#isClosed || this.#coordinator.isAbandoned()) {
      await this.close()
    }
  }
}

/** One machine: a container that captures. */
export class FarmMachine extends DurableObject<Environment> {
  /** Its run can stop it while it is still starting, or even before. */
  #isStopped = false

  async start({ run, index, program }: MachineStart): Promise<void> {
    const { container } = this.ctx

    if (!container) {
      throw new Error("This farm has no image. Add a container to `FarmMachine` in the Worker's config.")
    }

    await Promise.all([
      this.ctx.storage.setAlarm(Date.now() + MACHINE_LIMIT_MS),
      container.interceptOutboundHttp("farm.refracto", own.FarmLink({ props: { run, index } }))
    ])

    if (this.#isStopped) {
      await this.ctx.storage.deleteAlarm()

      return
    }

    container.start({
      image: container.images[IMAGE],
      instance: MACHINE,
      // A story can load a font or a picture from another website. The machine itself has no secrets.
      enableInternet: true,
      env: { REFRACTO_PROGRAM: program }
    })

    const lose = (reason: string) => own.FarmRun.getByName(run).lose(index, reason)
    this.ctx.waitUntil(
      container.monitor().then(
        () => lose("It ended before its work was done."),
        (error: Error) => lose(error.message)
      )
    )
  }

  async stop(): Promise<void> {
    this.#isStopped = true

    if (this.ctx.container?.running) {
      await this.ctx.container.destroy()
    }

    await this.ctx.storage.deleteAlarm()
    await this.ctx.storage.deleteAll()
  }

  async alarm(): Promise<void> {
    await this.stop()
  }
}

/** What a machine can reach under `http://farm.refracto`: the farm's files, and only its own run. */
export class FarmLink extends WorkerEntrypoint<Environment, MachineProps> {
  async fetch(request: Request): Promise<Response> {
    const { run, index } = this.ctx.props

    return (
      (await answerObject(farmObjects(r2Binding(this.env.BUCKET)), request)) ??
      own.FarmRun.getByName(run).answerMachine(index, request)
    )
  }
}

/** Captures the stories of many runs at once, as a Cloudflare Worker with containers. */
export default {
  async fetch(request: Request, environment: Environment): Promise<Response> {
    const { origin, pathname } = new URL(request.url)

    const mayEnter = createAccessCheck({
      audience: origin,
      key: environment.KEY,
      repositories: environment.REPOSITORIES?.split(",").map((name) => name.trim()) ?? []
    })

    if (!(await mayEnter(request.headers.get("authorization")))) {
      return new Response("This farm doesn't know you. Check its key, or its list of repositories.", { status: 401 })
    }

    const file = await answerObject(farmObjects(r2Binding(environment.BUCKET)), request)

    if (file) {
      return file
    }

    if (request.method === "POST" && pathname === "/runs") {
      const run: RunRequest = await request.json()
      const { machines, program, project, targetMs } = run

      if (
        !Number.isInteger(machines) ||
        machines < 1 ||
        !(targetMs > 0) ||
        !/^[\da-f]{64}$/.test(program) ||
        !project
      ) {
        return new Response("This farm doesn't understand the run. Update the farm, or Refracto.", { status: 400 })
      }

      const id = crypto.randomUUID()
      const started = await own.FarmRun.getByName(id).start(id, { ...run, machines: Math.min(machines, MOST_MACHINES) })

      return Response.json({ id, machines: started })
    }

    const id = /^\/runs\/([\da-f-]{36})\//.exec(pathname)?.[1]

    return id ? own.FarmRun.getByName(id).fetch(request) : new Response(null, { status: 404 })
  }
}
