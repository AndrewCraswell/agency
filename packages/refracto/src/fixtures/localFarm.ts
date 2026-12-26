import { spawn } from "node:child_process"
import { createServer } from "node:http"
import { fileURLToPath } from "node:url"
import { isString } from "es-toolkit"
import { onTestFinished } from "vite-plus/test"
import { answerObject } from "../farm/answerObject.ts"
import { createCoordinator, type Coordinator, type Preparation } from "../farm/coordinator.ts"
import { farmAt } from "../farm/farmAt.ts"
import type { FarmObjects } from "../farm/httpObjects.ts"

const START = fileURLToPath(new URL("../farm/start.mjs", import.meta.url))
const KEY = "a key for tests"

/** Another project in this repository can have another version of Playwright at the root. */
const USE_OUR_PLAYWRIGHT = `import { registerHooks } from "node:module"
registerHooks({ resolve: (specifier, context, next) =>
  next(specifier, specifier === "playwright-core" ? { ...context, parentURL: "${import.meta.resolve("playwright")}" } : context) })`

/**
 * A farm on this computer. Each of its machines is a process of its own, with the program that a real machine gets.
 * `losesMachine` stops the first machine as soon as it has work. After its first run, `warmsUp` holds back each Storybook
 * until a machine warms up with the last one.
 */
export async function startLocalFarm({ losesMachine = false, warmsUp = false } = {}) {
  const objects = memoryObjects()
  const machines: ReturnType<typeof spawn>[] = []
  let coordinator: Coordinator | undefined
  let lastPreparation: Preparation | null = null
  let warmUp = Promise.withResolvers<void>()

  async function startMachine(own: Coordinator, index: number, program: string) {
    const link = await serve(async (request) => {
      const response = (await answerObject(objects, request)) ?? (await own.answerMachine(String(index), request))

      if (lastPreparation && request.method === "GET" && request.url.endsWith(lastPreparation.files)) {
        warmUp.resolve()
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
          REFRACTO_WORKERS: "2"
        },
        stdio: ["ignore", "ignore", "inherit"]
      }
    )

    machine.once("exit", (code) => own.lose(String(index), `It ended with code ${code}.`))
    machines.push(machine)
  }

  const address = await serve(async (request) => {
    if (request.headers.get("authorization") !== `Bearer ${KEY}`) {
      return new Response("Wrong key", { status: 401 })
    }

    const { pathname } = new URL(request.url)

    if (pathname === "/runs") {
      const { machines: count, program }: { machines: number; program: string } = JSON.parse(await request.text())
      warmUp = Promise.withResolvers()

      const own = createCoordinator({
        machines: count,
        workersEach: 2,
        lastPreparation,
        onPrepared: (preparation) => {
          lastPreparation = preparation
        }
      })

      coordinator = own
      // As in a cloud, the program is on its way while the machines start.
      void waitForObject(objects, `files/${program}`).then(() =>
        Promise.all(Array.from({ length: count }, (_value, index) => startMachine(own, index, program)))
      )

      return Response.json({ id: "1" })
    }

    if (pathname === "/runs/1/close") {
      machines.forEach((machine) => machine.kill())

      return new Response(null, { status: 204 })
    }

    if (warmsUp && lastPreparation && request.method === "PUT" && pathname.endsWith("/preparation")) {
      await warmUp.promise
    }

    return (await answerObject(objects, request)) ?? coordinator!.answerClient(request)
  })

  onTestFinished(() => machines.forEach((machine) => machine.kill()))

  return farmAt({ address, key: KEY })
}

async function waitForObject(objects: FarmObjects, key: string) {
  while (!(await objects.has(key))) {
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

function memoryObjects(): FarmObjects {
  const files = new Map<string, Uint8Array>()

  return {
    name: "memory",
    has: async (key) => files.has(key),
    async read(key, length) {
      const bytes = files.get(key)

      return bytes ? { bytes: bytes.subarray(0, length), version: "1" } : null
    },
    async write(key, bytes) {
      files.set(key, bytes)

      return true
    }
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
