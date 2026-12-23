import path from "node:path"
import { fileExists, writeFileSafely } from "../adapters/files.ts"
import { summarizeRun } from "../engine/gate.ts"
import { runStorybook } from "../engine/run.ts"
import { checkBuilder } from "../engine/storybookBuild.ts"
import { plural } from "../plural.ts"
import { loadConfig } from "./config.ts"
import { formatSeconds, print, printRun } from "./output.ts"
import { createRunBinary, readGitDetails } from "./processes.ts"
import { forgetStorybook, saveStorybookRun } from "./savedStorybook.ts"

const DATA_DIR = ".refracto"

/** How long the browsers can take to close before the terminal says why nothing is happening. */
const CLOSING_NOTICE_MS = 1000

export interface RunFlags {
  accessibility: boolean
  buildDir?: string
  workers?: number
}

/** Builds the Storybook, captures it, and reports the result. Returns the exit code. */
export async function run(flags: RunFlags): Promise<number> {
  const projectDir = process.cwd()
  const config = await loadConfig(projectDir)
  const git = await readGitDetails(projectDir)
  await ignoreLocalData()

  const buildDir = path.resolve(flags.buildDir ?? path.join(DATA_DIR, "storybook"))

  if (!flags.buildDir) {
    print("Building the Storybook.")
    await forgetStorybook(buildDir)
    const startedAt = performance.now()
    await config.builder.build({
      projectDir,
      outputDir: buildDir,
      run: createRunBinary(config.packageManager, projectDir)
    })
    print(`Built in ${formatSeconds(performance.now() - startedAt)}.`)
  }

  await checkBuilder(buildDir, config.builder.builderPackages)

  const progress = createProgress()
  let passed = false
  let closingNotice: NodeJS.Timeout | undefined
  await runStorybook({
    project: config.project,
    ...git,
    buildDir,
    modes: config.modes,
    workers: flags.workers ?? config.workers,
    timeoutMs: config.storyTimeoutMs,
    accessibility: flags.accessibility && config.accessibility,
    accessibilityCacheDir: path.join(DATA_DIR, "cache", "accessibility"),
    runner: config.runner,
    blobs: config.blobs,
    records: config.records,
    onStart: ({ total, workers }) => {
      print(`Taking ${plural(total, "screenshot")} with ${plural(workers, "worker")}.`)
      progress.start(total)
    },
    onResult: progress.advance,
    async onFinish(record) {
      progress.stop()

      if (!flags.buildDir) {
        await saveStorybookRun(buildDir, record.id)
      }

      print(`Captured in ${formatSeconds(record.captureMs)} on ${record.environment.id}.`)

      const summary = summarizeRun(record)
      const outputDir = path.join(DATA_DIR, "runs", record.id)
      const reportFiles = await Promise.all(
        config.reporters.map((reporter) => reporter.write(record, summary, outputDir))
      )
      printRun(record, summary, reportFiles)
      passed = summary.passed
      closingNotice = setTimeout(() => print("\nWaiting for Chromium to close."), CLOSING_NOTICE_MS).unref()
    }
  })
  clearTimeout(closingNotice)
  // Node counts from the start of the process, so this covers everything the person waited for.
  print(`\nTotal time: ${formatSeconds(performance.now())}.`)

  return passed ? 0 : 1
}

/** Keeps everything except the approved baselines out of git. */
async function ignoreLocalData(): Promise<void> {
  const file = path.join(DATA_DIR, ".gitignore")

  if (!(await fileExists(file))) {
    await writeFileSafely(file, ["cache/", "images/", "runs/", "storybook/", ""].join("\n"))
  }
}

/** Shows a running count on one line. Logs that aren't a terminal, such as CI logs, get no count. */
function createProgress() {
  let done = 0
  let total = 0
  const show = () => {
    if (process.stdout.isTTY) {
      process.stdout.write(`\r${done} of ${total}`)
    }
  }

  return {
    start(count: number) {
      total = count
      show()
    },
    advance() {
      done += 1
      show()
    },
    stop() {
      if (process.stdout.isTTY) {
        process.stdout.write("\r\u001B[K")
      }
    }
  }
}
