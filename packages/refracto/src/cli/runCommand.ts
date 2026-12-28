import path from "node:path"
import { uniq } from "es-toolkit"
import { findCiProvider } from "../adapters/ciProviders.ts"
import { fileExists, writeFileSafely } from "../adapters/files.ts"
import type { FarmSession } from "../contracts/captureFarm.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { runStorybook } from "../engine/run.ts"
import type { RunPart } from "../engine/runParts.ts"
import { plural } from "../plural.ts"
import { buildStorybook } from "./buildStorybook.ts"
import { readCaptures, writeCaptures } from "./capturesFile.ts"
import { loadConfig, type ResolvedConfig } from "./config.ts"
import { DATA_DIR, STORYBOOK_DIR } from "./dataDir.ts"
import { findTextStream, formatSeconds, print, printJson } from "./output.ts"
import { startPart } from "./partFiles.ts"
import { readGitDetails } from "./processes.ts"
import { reportRun } from "./reportRun.ts"
import { saveStorybookRun } from "./savedStorybook.ts"
import { startFarm } from "./startFarm.ts"
import { printRunForScripts } from "./status.ts"

/** How long the browsers can take to close before the terminal says why nothing is happening. */
const CLOSING_NOTICE_MS = 1000

export interface RunFlags {
  accessibility: boolean
  buildDir?: string
  json?: boolean
  onlyChanged?: boolean
  part?: RunPart
  workers?: number
}

/**
 * Builds the Storybook, captures it, and reports the result. Returns the exit code. A part of a run has no result of its
 * own, so it only fails when it couldn't finish.
 */
export async function run(names: readonly string[], flags: RunFlags): Promise<number> {
  const onlyStories = names.length > 0 ? uniq(names) : undefined

  if (onlyStories) {
    checkNamedRun(flags)
  }

  const config = await loadConfig(process.cwd())

  if (!config.farm) {
    return captureStorybook({ ...flags, onlyStories }, config)
  }

  // The workflow on GitHub always names a part. `refracto ci parts` makes that the only one.
  if (flags.part && flags.part.count > 1) {
    throw new Error(
      "A farm shares the stories between its own machines, so a run has only one part. Pass `--part 1/1`."
    )
  }

  // The machines start while the Storybook is built, so nobody waits for them.
  const farm = startFarm(config.farm, config, Boolean(flags.onlyChanged || onlyStories))
  farm.catch(() => undefined)

  try {
    return await captureStorybook({ ...flags, onlyStories }, config, farm)
  } catch (error) {
    // The machines would otherwise wait for work until their time is up.
    await farm.then((session) => session.close()).catch(() => undefined)
    throw error
  }
}

/** Stops what would let a run of a few stories pass for a run of the whole project. */
function checkNamedRun({ onlyChanged, part }: RunFlags): void {
  if (part) {
    throw new Error("The parts of a run cover every story together. Use story names or --part, not both.")
  }

  if (onlyChanged) {
    throw new Error("--only-changed decides itself what to capture. Use story names or --only-changed, not both.")
  }

  const ci = findCiProvider()

  if (ci) {
    throw new Error(`On ${ci.name}, a run has to be about every story. Leave out the names.`)
  }
}

async function captureStorybook(
  flags: RunFlags & { onlyStories: readonly string[] | undefined },
  config: ResolvedConfig,
  farm?: Promise<FarmSession>
): Promise<number> {
  const projectDir = process.cwd()
  const ci = findCiProvider()
  const git = await readGitDetails(projectDir, await ci?.readChange(process.env))
  const part = flags.part && (await startPart(DATA_DIR, flags.part, config.blobs))
  await ignoreLocalData()

  const buildDir = path.resolve(flags.buildDir ?? STORYBOOK_DIR)

  if (!flags.buildDir) {
    await buildStorybook({ projectDir, outputDir: buildDir, buildScript: config.buildScript })
  }

  const progress = createProgress()
  let plannedKeys: readonly string[] = []
  let passed = false
  let finished: RunRecord | undefined
  let closingNotice: NodeJS.Timeout | undefined
  await runStorybook({
    project: config.project,
    ...git,
    projectDir,
    buildDir,
    modes: config.modes,
    workers: flags.workers ?? config.workers,
    part: flags.part,
    onlyStories: flags.onlyStories,
    ...(flags.onlyChanged && { onlyChangedSince: await readCaptures(DATA_DIR) }),
    timeoutMs: config.storyTimeoutMs,
    stabilizers: config.stabilizers,
    accessibility: flags.accessibility && config.accessibility,
    accessibilityCacheDir: path.join(DATA_DIR, "cache", "accessibility"),
    runner: config.runner,
    farm: await farm,
    blobs: part?.blobs ?? config.blobs,
    records: config.records,
    onStart: ({ total, workers, keys, reason }) => {
      plannedKeys = keys

      if (reason) {
        print(`Capturing every story, because ${reason}.`)
      }

      print(
        total === 0
          ? "No story can have changed, so there is nothing to capture."
          : `Taking ${plural(total, "screenshot")} with ${plural(workers, "worker")}.`
      )
      progress.start(total)
    },
    onResult: progress.advance,
    async onFinish(record, captures) {
      progress.stop()

      if (!flags.buildDir) {
        await saveStorybookRun(buildDir, record.id)
      }

      print(`Captured in ${formatSeconds(record.captureMs)} on ${record.environment.id}.`)

      if (part) {
        await part.save(record, plannedKeys, captures)
        print(`Saved part ${flags.part?.index} of ${flags.part?.count}. \`refracto ci merge\` joins the parts.`)
        passed = true
      } else {
        if (captures) {
          await writeCaptures(DATA_DIR, captures)
        }

        passed = await reportRun(record, config.reporters, ci)
        finished = record
      }

      closingNotice = setTimeout(() => print("\nWaiting for Chromium to close."), CLOSING_NOTICE_MS).unref()
    }
  })
  clearTimeout(closingNotice)
  // Node counts from the start of the process, so this covers everything the person waited for.
  print(`\nTotal time: ${formatSeconds(performance.now())}.`)

  if (flags.json) {
    await (finished ? printRunForScripts(finished, config) : printJson({ part: flags.part }))
  }

  return passed ? 0 : 1
}

/** Builds the Storybook without capturing it, so that several machines can share the captures. */
export async function build({ json = false }: { json?: boolean }): Promise<void> {
  const { buildScript } = await loadConfig(process.cwd())
  await ignoreLocalData()
  await buildStorybook({ projectDir: process.cwd(), outputDir: path.resolve(STORYBOOK_DIR), buildScript })

  if (json) {
    printJson({ storybook: STORYBOOK_DIR })
  }
}

/** Keeps everything except the approved baselines out of git. */
export async function ignoreLocalData(): Promise<void> {
  const file = path.join(DATA_DIR, ".gitignore")

  if (!(await fileExists(file))) {
    await writeFileSafely(file, ["cache/", "images/", "parts/", "runs/", "storybook/", ""].join("\n"))
  }
}

/** Shows a running count on one line. Logs that aren't a terminal, such as CI logs, get no count. */
function createProgress() {
  const stream = findTextStream()
  let done = 0
  let total = 0

  const show = () => {
    if (stream.isTTY) {
      stream.write(`\r${done} of ${total}`)
    }
  }

  return {
    start(count: number) {
      total = count
      show()
    },
    advance(this: void) {
      done += 1
      show()
    },
    stop() {
      if (stream.isTTY) {
        stream.write("\r\u001B[K")
      }
    }
  }
}
