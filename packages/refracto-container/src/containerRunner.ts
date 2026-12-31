import { randomUUID } from "node:crypto"
import { createServer } from "node:net"
import { countWorkers } from "@better-apps/refracto/adapters/countWorkers"
import { shareBrowsers } from "@better-apps/refracto/adapters/shareBrowsers"
import type { BrowserName, CaptureRunner } from "@better-apps/refracto/contracts/captureRunner"
import { hashCode } from "@better-apps/refracto/hash"
import { chromium, firefox, webkit, type Browser } from "playwright"
import { captureImageName } from "./captureImage.ts"
import { checkDrawing, expectedDrawing } from "./checkDrawing.ts"
import { planConnection, type Connection } from "./connection.ts"
import { findContainerTool, runTool } from "./containerTools.ts"
import { prepareImage } from "./prepareImage.ts"
import { connectWhenReady, ContainerStoppedError, startAgain } from "./startAgain.ts"

const START_LIMIT_MS = 30_000

/** The container also stops by itself once nobody uses it, so a run doesn't wait long for a tool that is stuck. */
const STOP_LIMIT_MS = 10_000

/**
 * Runs browsers in a small Linux container on this computer. The browser and the fonts come from the container, so
 * everyone on the team gets the same pixels, whatever system they use.
 */
export function containerRunner(options: { workersPerBrowser?: number } = {}): CaptureRunner {
  const { workersPerBrowser = 4 } = options
  // All sessions for this runner share the server, including concurrent starts on a cold machine.
  let starting: ReturnType<typeof startContainer> | undefined
  let users = 0

  async function acquire(name: BrowserName, launchArgs: readonly string[]) {
    starting ??= startContainer()
    users += 1
    const pending = starting

    async function release() {
      users -= 1

      if (!users) {
        starting = undefined
        const container = await pending.catch(() => null)
        await container?.stop()
      }
    }

    try {
      const container = await pending
      const connect = () => connectBrowser(container, name, launchArgs)
      const browser = await connectWhenReady(connect, container.readLog)

      return { browser, connect, release }
    } catch (error) {
      await release()
      throw error
    }
  }

  return {
    name: "container",
    defaultWorkers: countWorkers(),
    async open({ browser: name, launchArgs }) {
      const { release, connect, browser } = await startAgain(() => acquire(name, launchArgs))
      // It is needed anyway, and it can only connect once the container is ready.
      let first: Browser | null = browser

      try {
        await checkDrawing(browser, expectedDrawing[name])

        const browsers = shareBrowsers({
          workersPerBrowser,
          async launch() {
            const next = first ?? (await connect())
            first = null

            return next
          }
        })

        return {
          os: "linux",
          rendererId: `${await captureImageName()} ${await hashCode(import.meta.dirname)}`,
          connect: browsers.connect,
          async close() {
            try {
              await first?.close()
              await browsers.close()
            } finally {
              await release()
            }
          }
        }
      } catch (error) {
        await browser.close().catch(() => undefined)
        await release()
        throw error
      }
    }
  }
}

async function startContainer() {
  const tool = await findContainerTool()
  const image = await prepareImage(tool)
  const name = `refracto-${randomUUID()}`
  const secret = randomUUID()
  const port = await findFreePort()
  const connection = planConnection(port)

  const startArgs = [
    "run",
    ...tool.platformArgs,
    "--detach",
    "--rm",
    "--name",
    name,
    ...connection.startArgs,
    "--env",
    `REFRACTO_SECRET=${secret}`,
    image
  ]

  const { code, output } = await runTool(tool.command, startArgs, { limitMs: START_LIMIT_MS })

  if (code !== 0) {
    const message = `${tool.name} couldn't start the container for screenshots.\n${output.trim()}`
    // One that took too long would take too long again.
    throw code === null ? new Error(message) : new ContainerStoppedError(message)
  }

  return {
    address: `ws://127.0.0.1:${port}/${secret}`,
    connectOptions: connection.options,
    readLog: () => runTool(tool.command, ["logs", name], { limitMs: STOP_LIMIT_MS }),
    stop: async () => void (await runTool(tool.command, ["kill", name], { limitMs: STOP_LIMIT_MS }))
  }
}

function connectBrowser(
  { address, connectOptions }: { address: string; connectOptions: Connection["options"] },
  name: BrowserName,
  launchArgs: readonly string[]
): Promise<Browser> {
  const driver = name === "edge" || name === "chromium" ? chromium : { firefox, webkit }[name]
  const options = { args: launchArgs, headless: true, ...(name === "edge" && { channel: "msedge" }) }

  return driver.connect(address, {
    ...connectOptions,
    headers: { "x-playwright-launch-options": JSON.stringify(options) }
  })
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

  if (!(address instanceof Object)) {
    throw new Error("This computer has no free port for the container.")
  }

  return address.port
}
