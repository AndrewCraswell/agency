import { randomUUID } from "node:crypto"
import { createServer } from "node:net"
import { availableParallelism } from "node:os"
import { setTimeout as wait } from "node:timers/promises"
import { shareBrowsers } from "@repo/refracto/adapters/shareBrowsers"
import type { CaptureRunner } from "@repo/refracto/contracts/captureRunner"
import { chromium, type Browser } from "playwright"
import { buildImage, captureImageName, hasImage } from "./captureImage.ts"
import { checkDrawing } from "./checkDrawing.ts"
import { findContainerTool, runTool } from "./containerTools.ts"

const START_LIMIT_MS = 30_000
const RETRY_AFTER_MS = 50
/** The container also stops by itself once nobody uses it, so a run doesn't wait long for a tool that is stuck. */
const STOP_LIMIT_MS = 10_000

/** What a connection says while the server isn't listening yet. Some tools accept connections before it does. */
const STILL_STARTING = /ECONNREFUSED|ECONNRESET|socket hang up|code=1006/

/**
 * Runs browsers in a small Linux container on this computer. The browser and the fonts come from the container, so
 * everyone on the team gets the same pixels, whatever system they use.
 */
export function containerRunner(options: { workersPerBrowser?: number } = {}): CaptureRunner {
  const { workersPerBrowser = 4 } = options

  return {
    name: "container",
    defaultWorkers: Math.max(1, Math.floor(availableParallelism() / 2)),
    async open({ launchArgs }) {
      const container = await startContainer()

      try {
        const connect = () => connectBrowser(container.address, launchArgs)
        // The first browser is needed anyway, and it can only connect once the container is ready.
        let first: Browser | null = await connectWhenReady(connect, container.readLog)
        await checkDrawing(first)
        const browsers = shareBrowsers({
          workersPerBrowser,
          async launch() {
            const browser = first ?? (await connect())
            first = null

            return browser
          }
        })

        return {
          os: "linux",
          connect: browsers.connect,
          async close() {
            await first?.close()
            await browsers.close()
            await container.stop()
          }
        }
      } catch (error) {
        await container.stop()
        throw error
      }
    }
  }
}

async function startContainer() {
  const tool = await findContainerTool()
  const image = await captureImageName()

  if (!(await hasImage(tool, image))) {
    console.warn("Building the image for screenshots. This happens once, and takes about a minute.")
    await buildImage(tool, image)
  }

  const name = `refracto-${randomUUID()}`
  const secret = randomUUID()
  const port = await findFreePort()
  const startArgs = [
    "run",
    ...tool.platformArgs,
    "--detach",
    "--rm",
    "--name",
    name,
    // Only this computer can connect.
    "--publish",
    `127.0.0.1:${port}:3000`,
    "--env",
    `REFRACTO_SECRET=${secret}`,
    image
  ]
  const { code, output } = await runTool(tool.command, startArgs, { limitMs: START_LIMIT_MS })

  if (code !== 0) {
    throw new Error(`${tool.name} couldn't start the container for screenshots.\n${output.trim()}`)
  }

  return {
    address: `ws://127.0.0.1:${port}/${secret}`,
    readLog: async () => (await runTool(tool.command, ["logs", name], { limitMs: STOP_LIMIT_MS })).output.trim(),
    stop: async () => void (await runTool(tool.command, ["kill", name], { limitMs: STOP_LIMIT_MS }))
  }
}

function connectBrowser(address: string, launchArgs: readonly string[]): Promise<Browser> {
  return chromium.connect(address, {
    // Pages load the Storybook from this computer's own address, through the same connection.
    exposeNetwork: "<loopback>",
    headers: { "x-playwright-launch-options": JSON.stringify({ args: launchArgs, headless: true }) }
  })
}

async function connectWhenReady(connect: () => Promise<Browser>, readLog: () => Promise<string>): Promise<Browser> {
  const giveUpAt = performance.now() + START_LIMIT_MS

  for (;;) {
    try {
      return await connect()
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)

      if (message.includes("Playwright version mismatch")) {
        throw new Error(
          "This project's Playwright version doesn't match the one in the image for screenshots. Use the version of `playwright` that `@repo/refracto-container` depends on.",
          { cause: error }
        )
      }

      if (!STILL_STARTING.test(message) || performance.now() > giveUpAt) {
        throw new Error(`The browser in the container didn't start.\n${message}\n${await readLog()}`, { cause: error })
      }
    }

    await wait(RETRY_AFTER_MS)
  }
}

/** Not every tool can choose a free port by itself. */
async function findFreePort(): Promise<number> {
  const server = createServer()
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject)
    server.listen(0, "127.0.0.1", resolve)
  })
  const address = server.address()
  await new Promise((resolve) => server.close(resolve))

  if (!address || typeof address === "string") {
    throw new Error("This computer has no free port for the container.")
  }

  return address.port
}
