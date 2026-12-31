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
  const { passed } = await showWhile(json, (report) => project.run(names, flags, report))

  if (json && flags.part) {
    printJson({ part: flags.part })
  }

  return passed ? 0 : 1
}

/** Shows the progress and the result of a run: as a screen in a terminal, and line by line in a log. */
type Report = (progress: Progress) => void | Promise<void>

async function showWhile<Result>(json: boolean, work: (report: Report) => Promise<Result>): Promise<Result> {
  function withOutput(report: Report): Report {
    return (progress) => {
      const shown = report(progress)

      if (json && progress.type === "reported") {
        return Promise.resolve(shown)
          .then(() => printRunForScripts(progress.run, progress.blobs))
          .then(() => undefined)
      }

      return shown
    }
  }

  const output = findTextStream()
  const terminal = await readTerminal(output)

  if (!terminal.isInteractive) {
    const result = await work(withOutput(showProgress()))
    // Node counts from the start of the process, so this covers everything the person waited for.
    print(`\nTotal time: ${formatSeconds(performance.now())}.`)

    return result
  }

  const screen = showRun(terminal, { write: (text) => output.write(text), readSize: () => readSize(output) })

  try {
    return await work(withOutput(screen.report))
  } finally {
    screen.stop()
  }
}

/** Joins the parts that several machines captured. Returns the exit code. */
export async function merge(json = false): Promise<number> {
  const project = await openProject()
  const { passed } = await showWhile(json, (report) => project.merge(report))

  return passed ? 0 : 1
}
