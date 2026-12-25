import { Script } from "node:vm"
import type { Stabilizer, StabilizerSettings } from "../contracts/stabilizer.ts"
import { hashBytes } from "../hash.ts"
import type { ScreenshotSettings } from "./stabilizers/builtIn.ts"
import { listStabilizers } from "./stabilizers/list.ts"

/** A moment that the engine waits for. The engine handles the other two itself. */
type AwaitedMoment = Exclude<keyof Stabilizer, "beforePage" | "isStill">

/** What the page offers to the engine's page scripts. */
export interface PageStabilizers {
  /** Runs what every stabilizer does at this moment, one after another. `call` makes each call. */
  run(moment: AwaitedMoment, call?: <T>(start: () => T) => T): Promise<void>
  /** Whether nothing has moved that a stabilizer holds in place. */
  areStill(): boolean
  /** The name of the one that is running now, or null when none is. */
  current(): string | null
}

export interface PreparedStabilizers {
  /** Changes with everything that decides what the stabilizers do on a page. */
  id: string
  /** Has to run in the browser before any of the page's own scripts. */
  script: string
  screenshot: ScreenshotSettings
}

/** Gets the stabilizers ready that a project uses: Refracto's own without the ones it turned off, and the ones it added. */
export function prepareStabilizers(settings: StabilizerSettings): PreparedStabilizers {
  const own: Record<string, Stabilizer> = {}

  for (const [name, setting] of Object.entries(settings)) {
    if (setting) {
      own[name] = setting
    }
  }

  const stabilizers = Object.entries(listStabilizers(own)).filter(([name]) => settings[name] !== false)
  const parts = stabilizers.map(([name, stabilizer]) => `${JSON.stringify(name)}: ${writeStabilizer(name, stabilizer)}`)
  const script = `(${startStabilizers.toString()})({\n${parts.join(",\n")}\n})`

  const screenshot: ScreenshotSettings = Object.assign(
    {},
    ...stabilizers.map(([, stabilizer]) => ("screenshot" in stabilizer ? stabilizer.screenshot : undefined))
  )

  return { id: hashBytes(JSON.stringify([script, screenshot])), script, screenshot }
}

/** Writes a function as code for the browser. Returns null for one that has no code of its own, such as a bound one. */
export function writeFunction(run: Function): string | null {
  const text = run.toString()
  // A method of an object has no `function` in front of its name.
  const fromMethod = text.replace(/^(async\s+)?/, "$1function ")

  return [text, fromMethod].find(isExpression) ?? null
}

function writeStabilizer(name: string, stabilizer: Stabilizer): string {
  const moments = Object.entries(stabilizer).flatMap(([moment, run]) => {
    if (!(run instanceof Function)) {
      return []
    }

    const code = writeFunction(run)

    if (code === null) {
      throw new Error(`The browser can't run \`${moment}\` of the stabilizer "${name}".`)
    }

    return [`${moment}: ${code}`]
  })

  return `{ ${moments.join(",\n")} }`
}

function isExpression(code: string): boolean {
  try {
    return Boolean(new Script(`(${code})`))
  } catch {
    return false
  }
}

/**
 * Runs before any of the page's own scripts, and lets the stabilizers prepare the page.
 *
 * The browser gets this function as text. It can't use anything from outside its own body, except types.
 */
function startStabilizers(stabilizers: Readonly<Record<string, Stabilizer>>) {
  const entries = Object.entries(stabilizers)
  let running: string | null = null
  let problem: Error | null = null

  const explain = <Failure>(name: string, error: Failure) =>
    new Error(`The stabilizer "${name}" failed: ${error instanceof Error ? error.message : String(error)}`)

  for (const [name, stabilizer] of entries) {
    try {
      stabilizer.beforePage?.()
    } catch (error) {
      // Nobody hears about an error this early, so the next moment reports it.
      problem ??= explain(name, error)
    }
  }

  globalThis.__REFRACTO_STABILIZERS__ = {
    async run(moment, call = (start) => start()) {
      if (problem) {
        throw problem
      }

      for (const [name, stabilizer] of entries) {
        if (!stabilizer[moment]) {
          continue
        }

        running = name

        try {
          await call(() => stabilizer[moment]?.())
        } catch (error) {
          throw explain(name, error)
        } finally {
          running = null
        }
      }
    },
    areStill: () => entries.every(([, stabilizer]) => stabilizer.isStill?.() !== false),
    current: () => running
  }
}
