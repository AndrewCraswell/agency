import { isDeepStrictEqual } from "node:util"
import { githubHost } from "@better-apps/refracto/adapters/github/host"
import {
  listImages,
  projectFiles,
  projectObjects,
  type ProjectPlace
} from "@better-apps/refracto/adapters/projectObjects"
import { deployedRenderer, imageKeys } from "@better-apps/refracto/adapters/reviewPublisher"
import { answerObject } from "@better-apps/refracto/farm/answerObject"
import { createCoordinator, type Coordinator, type LastRun, type RunPlan } from "@better-apps/refracto/farm/coordinator"
import { projectPath, readProjectPath } from "@better-apps/refracto/farm/projectPath"
import { publishReview } from "@better-apps/refracto/farm/publishReview"
import { waitForObject } from "@better-apps/refracto/farm/waitForObject"
import { DurableObject, exports as own, WorkerEntrypoint, type EntrypointStub } from "cloudflare:workers"
import { CAPTURE_SERVICE } from "../captureService.ts"
import { r2Binding, type R2Bucket } from "../r2Binding.ts"
import { createAccessCheck, readProjects, isSame } from "./accessCheck.ts"
import { farmObjects } from "./farmObjects.ts"
import { imageIndex, type ImageDatabase } from "./imageIndex.ts"

/** What the Worker is connected to, and its settings. */
interface Environment {
  /** Where the pictures are. A dashboard can use the same bucket. */
  BUCKET: R2Bucket
  IMAGES?: ImageDatabase
  PUBLISH_KEY?: string
  FARM_IMAGE?: string
  RENDERER_MANIFEST?: string
  /** Lets a person's computer in, for every project. Without it, only workflows on GitHub can use the farm. It is a secret. */
  KEY?: string
  /** Each project, and the repository on GitHub whose workflows can use the farm for it, such as `acme/shop=ada/shop`. */
  PROJECTS?: string
}

/** The most machines that one run gets. */
const MOST_MACHINES = 250

/**
 * What each machine has. Usually two pages work at once, up to four when the stories are light, and only one when more would
 * be too much for the memory. For most projects, a browser with four needs less than 3 GB.
 */
const MACHINE = { vcpu: 4, memoryMib: 4096, diskMb: 4000 }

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
  place: ProjectPlace
}

interface RunRequest extends RunPlan {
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

/** What the project's last run needed. It is in the project's folder, where no machine can write it. */
const LAST_RUN = "last-run.json"

/** The only way to the bucket, so that nothing here can reach the files of another project. */
const openFiles = (bucket: R2Bucket, place: ProjectPlace) => projectObjects(r2Binding(bucket), place)

type Named<Methods> = { getByName(name: string): Methods }

declare module "cloudflare:workers" {
  /** The classes that this file exports, by name. */
  export const exports: {
    FarmRun: Named<{
      start(id: string, place: ProjectPlace, request: RunRequest): Promise<number>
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
  #place: ProjectPlace | null = null
  #program = ""
  #coordinator: Coordinator | null = null
  /** The machines that have been told to start. */
  #started: number[] = []
  #awake: ReturnType<typeof setTimeout> | undefined
  /** From then on, no machine may start. */
  #isClosed = false

  /** Returns how many machines the run starts with. */
  async start(id: string, place: ProjectPlace, { program, ...plan }: RunRequest): Promise<number> {
    const objects = openFiles(this.env.BUCKET, place)
    const [last] = await Promise.all([objects.read(LAST_RUN), this.ctx.storage.setAlarm(Date.now() + CHECK_MS)])

    const lastRun: LastRun | null = last && JSON.parse(new TextDecoder().decode(last.bytes))

    this.#id = id
    this.#place = place
    this.#program = program
    this.#coordinator = createCoordinator({
      plan,
      lastRun,
      onNeeded: (machines) => this.#startMachines(machines),
      onSilent: (index) => this.ctx.waitUntil(this.#machine(id, index).stop()),
      onFinished: (run) => {
        const bytes = new TextEncoder().encode(JSON.stringify(run))
        this.ctx.waitUntil(objects.write(LAST_RUN, bytes, { contentType: "application/json" }))
      }
    })

    this.#stayAwake()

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

  #startMachines(machines: readonly number[]): void {
    const place = this.#place

    if (this.#isClosed || !place || machines.length === 0) {
      return
    }

    this.#started.push(...machines)
    const isSaved = this.ctx.storage.put<StartedMachines>(STARTED, { run: this.#id, machines: this.#started })

    // The first thing a machine needs is its program, which can still be on its way.
    const program = waitForObject(farmObjects(openFiles(this.env.BUCKET, place)), `files/${this.#program}`)

    // The one who asks doesn't have to wait until each of them has been told.
    this.ctx.waitUntil(
      Promise.all(
        machines.map(async (index) => {
          try {
            await Promise.all([program, isSaved])

            if (this.#isClosed) {
              return
            }

            await this.#machine(this.#id, index).start({ run: this.#id, index, place, program: this.#program })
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

    if (this.env.RENDERER_MANIFEST && new URL(request.url).pathname.endsWith("/ready")) {
      const deployed = deployedRenderer(this.env.RENDERER_MANIFEST, this.env.FARM_IMAGE)
      const machine: typeof deployed = await request.clone().json()
      const expected = deployed.environment.browsers ?? [deployed.environment]
      const actual = machine.environment.browsers ?? [machine.environment]

      if (
        machine.rendererId !== deployed.rendererId ||
        !actual.length ||
        !actual.every((item) => expected.some((browser) => isDeepStrictEqual(browser, item)))
      ) {
        this.#coordinator.lose(String(index), "The machine differs from the deployed renderer manifest.")

        return new Response(null, { status: 409 })
      }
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

  async start({ run, index, place, program }: MachineStart): Promise<void> {
    const { container } = this.ctx

    if (!container) {
      throw new Error("This farm has no image. Add a container to `FarmMachine` in the Worker's config.")
    }

    await Promise.all([
      this.ctx.storage.setAlarm(Date.now() + MACHINE_LIMIT_MS),
      container.interceptOutboundHttp("farm.refracto", own.FarmLink({ props: { run, index, place } }))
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

/** What a machine can reach under `http://farm.refracto`: the farm's files of its own project, and only its own run. */
export class FarmLink extends WorkerEntrypoint<Environment, MachineProps> {
  async fetch(request: Request): Promise<Response> {
    const { run, index, place } = this.ctx.props

    return (
      (await answerObject(farmObjects(openFiles(this.env.BUCKET, place)), request)) ??
      own.FarmRun.getByName(run).answerMachine(index, request)
    )
  }
}

/** A run belongs to its project. With its ID alone, another project finds nothing. */
const nameRun = (place: ProjectPlace, id: string) => `${projectPath(place)}/${id}`

/** Captures the stories of many runs at once, as a Cloudflare Worker with containers. */
export default {
  async fetch(incoming: Request, environment: Environment): Promise<Response> {
    const projects = readProjects(environment.PROJECTS ?? "")

    if (!projects) {
      return new Response("This farm isn't set up yet. PROJECTS has to look like acme/shop=ada/shop.", {
        status: 503,
        headers: CAPTURE_SERVICE
      })
    }

    const { origin } = new URL(incoming.url)
    const mayEnter = createAccessCheck({ audience: origin, key: environment.KEY, host: githubHost(), projects })
    const asked = readProjectPath(incoming)

    if (
      asked &&
      incoming.method === "POST" &&
      environment.PUBLISH_KEY &&
      (await isSame(incoming.headers.get("authorization") ?? "", "Bearer " + environment.PUBLISH_KEY))
    ) {
      const { place, request } = asked

      if (
        !projects.some((item) => item.organization === place.organization && item.project === place.project) ||
        !environment.IMAGES
      ) {
        return new Response(null, { status: 403 })
      }

      const files = projectFiles(r2Binding(environment.BUCKET), place)
      const index = imageIndex(environment.IMAGES, projectPath(place), files)
      const path = new URL(request.url).pathname

      if (path === "/publish") {
        return index.publish(() => publishReview(files, request, index.confirm))
      }

      if (path === "/retire") {
        return index.retire(imageKeys.parse(await request.json()))
      }

      return new Response(null, { status: 404 })
    }

    if (!asked || !(await mayEnter(incoming.headers.get("authorization"), asked.place))) {
      return new Response("This farm doesn't know you. Check its key, or its list of projects.", {
        status: 401,
        headers: CAPTURE_SERVICE
      })
    }

    const { place, request } = asked
    const { pathname } = new URL(request.url)
    const files = openFiles(environment.BUCKET, place)

    if (request.method === "GET" && pathname === "/renderer") {
      return environment.RENDERER_MANIFEST
        ? Response.json(deployedRenderer(environment.RENDERER_MANIFEST, environment.FARM_IMAGE))
        : new Response(null, { status: 204 })
    }

    if (request.method === "POST" && pathname === "/image-inventory") {
      const parsed = imageKeys.safeParse(await request.json())

      if (!parsed.success) {
        return new Response(null, { status: 400 })
      }

      const hashes = parsed.data

      const stored = environment.IMAGES
        ? await imageIndex(
            environment.IMAGES,
            projectPath(place),
            projectFiles(r2Binding(environment.BUCKET), place)
          ).lookup(hashes)
        : await listImages(files.list.bind(files))

      if (!stored) {
        return new Response(null, { status: 204 })
      }

      const known = new Set(stored)
      const bits = new Uint8Array(Math.ceil(hashes.length / 8))
      hashes.forEach((hash, n) => {
        if (known.has(hash)) {
          const offset = Math.floor(n / 8)
          bits[offset] = bits[offset]! + 2 ** (n % 8)
        }
      })

      return new Response(bits)
    }

    const file = await answerObject(farmObjects(files), request)

    if (file) {
      return file
    }

    if (request.method === "POST" && pathname === "/runs") {
      const run: RunRequest = await request.json()
      const { machines, program, targetMs } = run

      if (!Number.isInteger(machines) || machines < 1 || !(targetMs > 0) || !/^[\da-f]{64}$/.test(program)) {
        return new Response("This farm doesn't understand the run. Update the farm, or Refracto.", { status: 400 })
      }

      const id = crypto.randomUUID()
      const name = nameRun(place, id)
      const plan = { ...run, machines: Math.min(machines, MOST_MACHINES) }
      const started = await own.FarmRun.getByName(name).start(name, place, plan)

      return Response.json({ id, machines: started })
    }

    const id = /^\/runs\/([\da-f-]{36})\//.exec(pathname)?.[1]

    return id ? own.FarmRun.getByName(nameRun(place, id)).fetch(request) : new Response(null, { status: 404 })
  }
}
