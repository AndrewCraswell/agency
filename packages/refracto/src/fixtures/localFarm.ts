import { spawn } from "node:child_process"
import { fileURLToPath } from "node:url"
import { onTestFinished } from "vite-plus/test"
import { answerObject } from "../farm/answerObject.ts"
import { createCoordinator, type Coordinator, type LastRun, type RunPlan } from "../farm/coordinator.ts"
import { farmAt } from "../farm/farmAt.ts"
import { readProjectPath } from "../farm/projectPath.ts"
import { serveMachine } from "../farm/serveMachine.ts"
import { waitForObject } from "../farm/waitForObject.ts"
import { memoryObjects } from "./memoryObjects.ts"

const START = fileURLToPath(new URL("../farm/start.mjs", import.meta.url))
export const LOCAL_FARM_KEY = "a key for tests"

/** Another project in this repository can have another version of Playwright at the root. */
const USE_OUR_PLAYWRIGHT = `import { registerHooks } from "node:module"
registerHooks({ resolve: (specifier, context, next) =>
  next(specifier, specifier === "playwright-core" ? { ...context, parentURL: "${import.meta.resolve("playwright")}" } : context) })`

/**
 * A farm on this computer. Each of its machines is a process of its own, with the program that a real machine gets.
 * Set losesMachine to stop the first machine as soon as it has work.
 */
export async function startLocalFarm({ losesMachine = false, processors = 2 } = {}) {
  const objects = memoryObjects()
  const machines: ReturnType<typeof spawn>[] = []
  const problems: string[] = []
  let coordinator: Coordinator | undefined
  let lastRun: LastRun | null = null

  async function startMachine(own: Coordinator, index: number, program: string) {
    const link = await serve(async (request) => {
      if (request.url.endsWith("/problem")) {
        problems.push(await request.clone().text())
      }

      const response = (await answerObject(objects, request)) ?? (await own.answerMachine(String(index), request))

      if (losesMachine && index === 0 && request.url.endsWith("/work")) {
        machine.kill()
      }

      return response
    })

    const machine = launchTestMachine(link, program, processors)
    machine.once("exit", (code) => {
      const ending = `It ended with code ${code}.`

      // Stopping it from outside gives no code.
      if (code) {
        problems.push(ending)
      }

      own.lose(String(index), ending)
    })
    machines.push(machine)
  }

  const address = await serve(async (incoming) => {
    const { request } = readProjectPath(incoming)!

    if (request.headers.get("authorization") !== `Bearer ${LOCAL_FARM_KEY}`) {
      return new Response("Wrong key", { status: 401 })
    }

    const { pathname } = new URL(request.url)

    // The local farm measures the browser on its first machine instead of deploying a manifest.
    if (request.method === "GET" && pathname === "/renderer") {
      return new Response(null, { status: 204 })
    }

    if (pathname === "/runs") {
      const { program, ...plan }: RunPlan & { program: string } = JSON.parse(await request.text())

      const own = createCoordinator({
        plan,
        lastRun,
        onFinished: (finished) => {
          lastRun = finished
        },
        onNeeded: (numbers) =>
          void waitForObject(objects, `files/${program}`).then(() =>
            Promise.all(numbers.map((number) => startMachine(own, number, program)))
          )
      })

      coordinator = own

      return Response.json({ id: "1", machines: own.machines() })
    }

    if (pathname === "/runs/1/close") {
      machines.forEach((machine) => machine.kill())

      return new Response(null, { status: 204 })
    }

    return (
      (await answerObject(objects, request)) ??
      coordinator?.answerClient(request) ??
      new Response(null, { status: 404 })
    )
  })

  onTestFinished(() => machines.forEach((machine) => machine.kill()))

  return {
    ...farmAt({ address, key: LOCAL_FARM_KEY, organization: "contoso", project: "fake" }),
    objects,
    /** Why machines broke. The farm puts others in their place, so the results don't show it. */
    problems
  }
}

async function serve(answer: (request: Request) => Promise<Response>) {
  const server = await serveMachine(answer)
  onTestFinished(server.close)

  return server.address
}

export function launchTestMachine(link: string, program: string, processors = 2) {
  return spawn(
    process.execPath,
    ["--import", `data:text/javascript,${encodeURIComponent(USE_OUR_PLAYWRIGHT)}`, START],
    {
      env: {
        ...process.env,
        REFRACTO_FARM: link,
        REFRACTO_PROGRAM: program,
        REFRACTO_RENDERER: "test image",
        REFRACTO_PAGES: String(processors)
      },
      stdio: ["ignore", "ignore", "inherit"]
    }
  )
}
