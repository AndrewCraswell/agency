import { spawn } from "node:child_process"
import { createServer } from "node:http"
import { fileURLToPath } from "node:url"
import { isString } from "es-toolkit"
import { onTestFinished } from "vite-plus/test"
import { answerObject } from "../farm/answerObject.ts"
import { createCoordinator, type Coordinator, type LastRun, type RunPlan } from "../farm/coordinator.ts"
import { farmAt } from "../farm/farmAt.ts"
import { readProjectPath } from "../farm/projectPath.ts"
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
 * `losesMachine` stops the first machine as soon as it has work. After its first run, `warmsUp` holds back each Storybook
 * until a machine has got the last one to warm up with and `isWarm` settles. `changeLastRun` changes what the farm
 * remembers of a run. `processors` is how many a machine seems to have. Half as many pages work from the start.
 */
export async function startLocalFarm({
  losesMachine = false,
  warmsUp = false,
  isWarm = async (): Promise<void> => undefined,
  processors = 2,
  changeLastRun = (run: LastRun) => run
} = {}) {
  const objects = memoryObjects()
  const machines: ReturnType<typeof spawn>[] = []
  const problems: string[] = []
  let coordinator: Coordinator | undefined
  let lastRun: LastRun | null = null
  let warmUp = Promise.withResolvers<void>()

  async function startMachine(own: Coordinator, index: number, program: string) {
    const link = await serve(async (request) => {
      if (request.url.endsWith("/problem")) {
        problems.push(await request.clone().text())
      }

      const response = (await answerObject(objects, request)) ?? (await own.answerMachine(String(index), request))

      if (lastRun && request.method === "GET" && request.url.endsWith(lastRun.preparation.files)) {
        void isWarm().then(warmUp.resolve)
      }

      if (losesMachine && index === 0 && request.url.endsWith("/work")) {
        machine.kill()
      }

      return response
    })

    const machine = spawn(
      process.execPath,
      ["--import", `data:text/javascript,${encodeURIComponent(USE_OUR_PLAYWRIGHT)}`, START],
      {
        env: {
          ...process.env,
          REFRACTO_FARM: link,
          REFRACTO_PROGRAM: program,
          REFRACTO_PAGES: String(processors)
        },
        stdio: ["ignore", "ignore", "inherit"]
      }
    )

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

    if (pathname === "/runs") {
      const { program, ...plan }: RunPlan & { program: string } = JSON.parse(await request.text())
      warmUp = Promise.withResolvers()

      const own = createCoordinator({
        plan,
        lastRun,
        onFinished: (finished) => {
          lastRun = changeLastRun(finished)
        },
        // As in a cloud, the program is on its way while the machines start.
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

    if (warmsUp && lastRun && request.method === "PUT" && pathname.endsWith("/preparation")) {
      await warmUp.promise
    }

    return (await answerObject(objects, request)) ?? coordinator!.answerClient(request)
  })

  onTestFinished(() => machines.forEach((machine) => machine.kill()))

  return {
    ...farmAt({ address, key: LOCAL_FARM_KEY, organization: "contoso", project: "fake" }),
    objects,
    /** Why machines broke. The farm puts others in their place, so the results don't show it. */
    problems
  }
}

/** Serves what a web-style function answers. Returns the address. */
async function serve(answer: (request: Request) => Promise<Response>): Promise<string> {
  const server = createServer(async (incoming, outgoing) => {
    const chunks: Uint8Array[] = await incoming.toArray()

    const request = new Request(new URL(incoming.url ?? "/", `http://${incoming.headers.host}`), {
      method: incoming.method,
      headers: Object.entries(incoming.headers).flatMap(([name, value]) => (value ? [[name, String(value)]] : [])),
      ...(chunks.length > 0 && { body: Buffer.concat(chunks) })
    })

    const response = await answer(request)
    outgoing.writeHead(response.status, Object.fromEntries(response.headers))

    for await (const chunk of response.body ?? []) {
      outgoing.write(chunk)
    }

    outgoing.end()
  })

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  onTestFinished(() => {
    server.closeAllConnections()
    server.close()
  })

  const address = server.address()

  if (!address || isString(address)) {
    throw new Error("The farm for tests didn't get a port.")
  }

  return `http://127.0.0.1:${address.port}`
}
