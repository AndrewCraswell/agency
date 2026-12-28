import path from "node:path"
import { uniq } from "es-toolkit"
import { findCiProvider } from "../adapters/ciProviders.ts"
import { fileExists, writeFileSafely } from "../adapters/files.ts"
import type { FarmSession } from "../contracts/captureFarm.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { runStorybook } from "../engine/run.ts"
import type { RunPart } from "../engine/runParts.ts"
import { buildStorybook } from "./buildStorybook.ts"
import { readCaptures, writeCaptures } from "./capturesFile.ts"
import { readChecks } from "./checksFile.ts"
import { loadConfig, type ResolvedConfig } from "./config.ts"
import { DATA_DIR, STORYBOOK_DIR } from "./dataDir.ts"
import { startPart } from "./partFiles.ts"
import { readGitDetails } from "./processes.ts"
import type { ReportProgress } from "./progress.ts"
import { reportRun } from "./reportRun.ts"
import { saveStorybookRun } from "./savedStorybook.ts"
import { startFarm } from "./startFarm.ts"
import { addUnstableRun, readUnstableRuns } from "./unstableRuns.ts"

/** How long the browsers can take to close before the person hears why nothing is happening. */
const CLOSING_NOTICE_MS = 1000

interface RunFlags {
  accessibility: boolean
  buildDir?: string
  onlyChanged?: boolean
  part?: RunPart
  workers?: number
}

interface FinishedRun {
  config: ResolvedConfig
  /** A part of a run has no result of its own, so it only fails when it couldn't finish. */
  passed: boolean
  /** Null for a part of a run. */
  run: RunRecord | null
}

/** Builds the Storybook, captures it, and reports the result. */
export async function run(names: readonly string[], flags: RunFlags, report: ReportProgress): Promise<FinishedRun> {
  const onlyStories = names.length > 0 ? uniq(names) : undefined

  if (onlyStories) {
    checkNamedRun(flags)
  }

  const config = await loadConfig(process.cwd())

  if (!config.farm) {
    return captureStorybook({ ...flags, onlyStories }, config, report)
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
    return await captureStorybook({ ...flags, onlyStories }, config, report, farm)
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
  report: ReportProgress,
  farm?: Promise<FarmSession>
): Promise<FinishedRun> {
  const projectDir = process.cwd()
  const ci = findCiProvider()
  const git = await readGitDetails(projectDir, await ci?.readChange(process.env))
  const part = flags.part && (await startPart(DATA_DIR, flags.part, config.blobs))
  const blobs = part?.blobs ?? config.blobs
  await ignoreLocalData()
  const [checks, unstableRuns] = await Promise.all([readChecks(projectDir), readUnstableRuns(DATA_DIR)])
  report({ type: "started", project: config.project, branch: git.branch })

  const buildDir = path.resolve(flags.buildDir ?? STORYBOOK_DIR)

  if (!flags.buildDir) {
    await buildStorybook({ projectDir, outputDir: buildDir, buildScript: config.buildScript }, report)
  }

  let plannedKeys: readonly string[] = []
  let passed = false
  let finished: RunRecord | null = null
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
    blobs,
    records: config.records,
    checks,
    unstableRuns,
    onStart: ({ keys, ...plan }) => {
      plannedKeys = keys
      report({ type: "capturing", ...plan })
    },
    onResult: (result) => report({ type: "storyCaptured", result, blobs }),
    async onFinish(record, captures) {
      if (!flags.buildDir) {
        await saveStorybookRun(buildDir, record.id)
      }

      report({ type: "captured", ms: record.captureMs, environment: record.environment.id, machines: null })

      if (flags.part && part) {
        await part.save(record, plannedKeys, captures)
        report({ type: "partSaved", part: flags.part })
        passed = true
      } else {
        if (captures) {
          await writeCaptures(DATA_DIR, captures)
        }

        await addUnstableRun(DATA_DIR, record)
        passed = await reportRun(record, config.reporters, ci, report)
        finished = record
      }

      closingNotice = setTimeout(() => report({ type: "browsersClosing" }), CLOSING_NOTICE_MS).unref()
    }
  })
  clearTimeout(closingNotice)

  return { config, passed, run: finished }
}

/** Builds the Storybook without capturing it, so that several machines can share the captures. Returns its folder. */
export async function build(report: ReportProgress): Promise<string> {
  const { buildScript } = await loadConfig(process.cwd())
  await ignoreLocalData()
  await buildStorybook({ projectDir: process.cwd(), outputDir: path.resolve(STORYBOOK_DIR), buildScript }, report)

  return STORYBOOK_DIR
}

/** Keeps everything except the approved baselines out of git. */
export async function ignoreLocalData(): Promise<void> {
  const file = path.join(DATA_DIR, ".gitignore")

  if (!(await fileExists(file))) {
    await writeFileSafely(file, ["cache/", "images/", "parts/", "runs/", "storybook/", ""].join("\n"))
  }
}
