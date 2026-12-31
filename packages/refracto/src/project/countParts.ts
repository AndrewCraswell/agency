import { findCiProvider } from "../adapters/ciProviders.ts"
import { planCaptures } from "../engine/capturePlan.ts"
import { identifySettings } from "../engine/captureSettings.ts"
import { askAgain } from "../engine/externalFiles.ts"
import { fingerprintStories } from "../engine/finishedFiles/fingerprintStories.ts"
import { divideRun } from "../engine/runParts.ts"
import { readSiteFile } from "../engine/siteServer.ts"
import { readStories } from "../engine/storybookBuild.ts"
import { captureTables, reuseChecks, selectStories } from "../engine/storySelection.ts"
import { createSpool } from "../spool.ts"
import { readCaptures } from "./capturesFile.ts"
import { loadConfig, type ResolvedConfig } from "./config.ts"
import { DATA_DIR } from "./dataDir.ts"
import { readGitDetails } from "./processes.ts"

interface PartsFlags {
  accessibility: boolean
  buildDir: string
  onlyChanged?: boolean
}

/** Tells CI how many machines this Storybook is worth. Each entry of the list is a value for `run --part`. */
export async function countParts(flags: PartsFlags): Promise<string[]> {
  const config = await loadConfig(process.cwd())
  // A farm shares the stories between its own machines, so one machine of the CI service is enough.
  const captures = config.farm ? 1 : await countCaptures(config, flags)

  return divideRun(captures).map(({ index, count }) => `${index}/${count}`)
}

/**
 * Counts the captures that a run would take. No browser is open yet, so this expects the same one as before. If that is
 * wrong, the run captures every story, only with fewer machines than it would have got.
 */
async function countCaptures(config: ResolvedConfig, flags: PartsFlags): Promise<number> {
  const { modes, project, records, stabilizers, storyTimeoutMs } = config
  const { buildDir } = flags
  const plan = planCaptures(await readStories(buildDir), modes)
  using previous = createSpool()
  const since = flags.onlyChanged ? await readCaptures(DATA_DIR, captureTables(previous)) : null

  if (!since) {
    return plan.length
  }

  const { environment, rendererId } = since
  const { branch, commit } = await readGitDetails(process.cwd(), await findCiProvider()?.readChange(process.env))

  const [settings, fingerprintResult, manifest] = await Promise.all([
    identifySettings({
      accessibility: flags.accessibility && config.accessibility,
      stabilizers,
      timeoutMs: storyTimeoutMs
    }),
    fingerprintStories(buildDir),
    records.loadBaselines({ project, branch, commit, environment })
  ])

  const { rest, toCapture } = await selectStories({
    plan,
    modes,
    since,
    conditions: { settings, environment, rendererId },
    fingerprintResult,
    manifest,
    ...reuseChecks(config.blobs, records, { project, branch, commit, environment }, plan, manifest),
    readFile: (file) => readSiteFile(buildDir, file),
    askAgain
  })

  return toCapture.length + ((await rest)?.toCapture.length ?? 0)
}
