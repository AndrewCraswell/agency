import { setTimeout as wait } from "node:timers/promises"
import type { CommandResult } from "./containerTools.ts"

const START_ATTEMPTS = 3
const START_LIMIT_MS = 30_000
const RETRY_AFTER_MS = 50

/** A container is usually ready before this, so most runs never have to ask whether it still exists. */
const LOOK_AFTER_MS = 1000

/** What a connection says while the server isn't listening yet. Some tools accept connections before it does. */
const STILL_STARTING = /ECONNREFUSED|ECONNRESET|socket hang up|code=1006/

/** The container didn't start, or stopped right away. */
export class ContainerStoppedError extends Error {}

/**
 * Starts a container, and starts another when it stops right away. That happens when another program takes the port
 * between finding it and using it. The next container gets a port of its own.
 */
export async function startAgain<T>(start: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await start()
    } catch (error) {
      if (!(error instanceof ContainerStoppedError) || attempt === START_ATTEMPTS) {
        throw error
      }
    }
  }
}

/** Connects as soon as the container answers. */
export async function connectWhenReady<T>(
  connect: () => Promise<T>,
  readLog: () => Promise<CommandResult>
): Promise<T> {
  const startedAt = performance.now()

  for (;;) {
    try {
      return await connect()
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      const waitedMs = performance.now() - startedAt

      if (message.includes("Playwright version mismatch")) {
        throw new Error(
          "This project's Playwright version doesn't match the one in the image for screenshots. Use the version of `playwright` that `@better-apps/refracto-container` depends on.",
          { cause: error }
        )
      }

      if (!STILL_STARTING.test(message) || waitedMs > START_LIMIT_MS) {
        const { output } = await readLog()
        throw new Error(`The browser in the container didn't start.\n${message}\n${output.trim()}`, { cause: error })
      }

      if (waitedMs > LOOK_AFTER_MS && (await isGone(readLog))) {
        throw new ContainerStoppedError(`The container for screenshots stopped right away.\n${message}`, {
          cause: error
        })
      }
    }

    await wait(RETRY_AFTER_MS)
  }
}

/** A container is deleted when it stops, and its log with it. A tool that doesn't answer in time says nothing about that. */
async function isGone(readLog: () => Promise<CommandResult>): Promise<boolean> {
  const { code } = await readLog()

  return code !== null && code !== 0
}
