import type { RunPart } from "@better-apps/refracto/engine/runParts"
import { openProject } from "./openProject.ts"
import { formatSeconds, print, printJson } from "./output.ts"
import { showProgress } from "./showProgress.ts"
import { printRunForScripts } from "./status.ts"

interface RunFlags {
  accessibility: boolean
  buildDir?: string
  json?: boolean
  onlyChanged?: boolean
  part?: RunPart
  workers?: number
}

/** Captures the project's stories, and says what changed. Returns the exit code. */
export async function run(names: readonly string[], { json = false, ...flags }: RunFlags): Promise<number> {
  const project = await openProject()
  const { config, passed, run: finished } = await project.run(names, flags, showProgress())
  // Node counts from the start of the process, so this covers everything the person waited for.
  print(`\nTotal time: ${formatSeconds(performance.now())}.`)

  if (json) {
    await (finished ? printRunForScripts(finished, config) : printJson({ part: flags.part }))
  }

  return passed ? 0 : 1
}

/** Joins the parts that several machines captured. Returns the exit code. */
export async function merge(json = false): Promise<number> {
  const project = await openProject()
  const { config, passed, run: joined } = await project.merge(showProgress())

  if (json) {
    await printRunForScripts(joined, config)
  }

  return passed ? 0 : 1
}
