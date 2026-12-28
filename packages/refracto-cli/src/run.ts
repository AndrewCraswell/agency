import type { RunPart } from "@better-apps/refracto/engine/runParts"
import { openProject, type Progress } from "./openProject.ts"
import { findTextStream, formatSeconds, print, printJson } from "./output.ts"
import { showProgress } from "./showProgress.ts"
import { showRun } from "./showRun.ts"
import { printRunForScripts } from "./status.ts"
import { readSize, readTerminal } from "./terminal/readTerminal.ts"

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
  const { config, passed, run: finished } = await showWhile((report) => project.run(names, flags, report))

  if (json) {
    await (finished ? printRunForScripts(finished, config) : printJson({ part: flags.part }))
  }

  return passed ? 0 : 1
}

/** Shows the progress and the result of a run: as a screen in a terminal, and line by line in a log. */
async function showWhile<Result>(work: (report: (progress: Progress) => void) => Promise<Result>): Promise<Result> {
  const output = findTextStream()
  const terminal = await readTerminal(output)

  if (!terminal.isInteractive) {
    const result = await work(showProgress())
    // Node counts from the start of the process, so this covers everything the person waited for.
    print(`\nTotal time: ${formatSeconds(performance.now())}.`)

    return result
  }

  const screen = showRun(terminal, { write: (text) => output.write(text), readSize: () => readSize(output) })

  try {
    return await work(screen.report)
  } finally {
    screen.stop()
  }
}

/** Joins the parts that several machines captured. Returns the exit code. */
export async function merge(json = false): Promise<number> {
  const project = await openProject()
  const { config, passed, run: joined } = await showWhile((report) => project.merge(report))

  if (json) {
    await printRunForScripts(joined, config)
  }

  return passed ? 0 : 1
}
