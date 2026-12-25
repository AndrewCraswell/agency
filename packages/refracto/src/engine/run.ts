import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import path from "node:path"
import type { BaselineManifest, BaselineScope } from "../contracts/baselines.ts"
import type { BlobStore } from "../contracts/blobStore.ts"
import type { CaptureModes } from "../contracts/captureMode.ts"
import type { BrowserName, CaptureRunner, CaptureSession } from "../contracts/captureRunner.ts"
import type { RecordStore } from "../contracts/recordStore.ts"
import type { Author, RunRecord, StoryIdentity, StoryResult } from "../contracts/runRecord.ts"
import type { StabilizerSettings } from "../contracts/stabilizer.ts"
import type { StorybookBuilder } from "../contracts/storybookBuilder.ts"
import { AXE_PATH, createFileCache, describeRules } from "./accessibility.ts"
import { measureEnvironment } from "./captureEnvironment.ts"
import { compareText, parseKey, planCaptures } from "./capturePlan.ts"
import { identifySettings, readVersion } from "./captureSettings.ts"
import { startCaptureWorker } from "./captureWorker.ts"
import { createComparisonPool } from "./comparisonPool.ts"
import { createExternalFileLog, askAgain } from "./externalFiles.ts"
import { isAgreedChange, markKnownUnstable } from "./knownUnstable.ts"
import { prepareStabilizers } from "./pageStabilizers.ts"
import { runQueue } from "./queue.ts"
import { CHROMIUM_LAUNCH_ARGS } from "./renderingProfile.ts"
import { leaveOutDetails, listPassedRules } from "./reviewDetails.ts"
import { createRunId, takePart, type RunPart } from "./runParts.ts"
import { readSiteFile, serveSite } from "./siteServer.ts"
import { createBaselineFinder } from "./storyBaseline.ts"
import { readStories } from "./storybookBuild.ts"
import {
  saveCaptures,
  selectStories,
  takeOverResult,
  type SavedCaptures,
  type StorySelection
} from "./storySelection.ts"

const BROWSER: BrowserName = "chromium"

/** How many saved runs to search for unstable stories. Each one is read from disk whole. */
const EARLIER_RUNS = 50

export interface RunOptions {
  project: string
  branch: string
  commit: string
  title: string | null
  author: Author | null
  /** The folder that the paths of story files start from. */
  projectDir: string
  /** The finished Storybook. */
  buildDir: string
  modes: CaptureModes
  /** Uses the runner's own default when not set. */
  workers?: number
  /** Captures only this share of the stories. The result isn't a whole run, so it isn't saved as one. */
  part?: RunPart
  /**
   * Captures only the stories that can look different from what this run captured, and takes over the results of the
   * others. Null when there is none, which captures every story. So does leaving it out.
   */
  onlyChangedSince?: SavedCaptures | null
  /** The builder's own way to tell which stories changed, if it has one. */
  fingerprintStories?: StorybookBuilder["fingerprintStories"]
  timeoutMs: number
  /** What the project adds to the built-in stabilizers, and which of them it turns off. */
  stabilizers: StabilizerSettings
  accessibility: boolean
  /** Where to keep accessibility results between runs, or null to check every story again. */
  accessibilityCacheDir: string | null
  runner: CaptureRunner
  blobs: BlobStore
  records: RecordStore
  onStart?(plan: RunPlan): void
  /** Receives each result as it finishes, before the run looks for stories that earlier runs found unstable. */
  onResult?(this: void, result: StoryResult): void
  /**
   * Receives the saved run before the browsers close. Chromium closes with low-priority threads, so when other programs
   * use the whole processor, that can take longer than the captures. `captures` is what later runs can start from, or
   * null if this run didn't capture every story.
   */
  onFinish?(run: RunRecord, captures: SavedCaptures | null): Promise<void>
}

export interface RunPlan {
  /** How many captures this machine takes. */
  total: number
  workers: number
  /** Every story and mode of the whole run, even when this is one part of it. */
  keys: readonly string[]
  /** Why `onlyChangedSince` left out nothing, to follow the word "because". */
  reason: string | null
}

/** Captures the stories, compares each one with its baseline, and saves the run. */
export async function runStorybook(options: RunOptions): Promise<RunRecord> {
  const { modes, onlyChangedSince: since, part, records, runner } = options
  const startedAt = new Date()
  const wholePlan = planCaptures(await readStories(options.buildDir), modes)

  if (wholePlan.length === 0) {
    throw new Error("This Storybook has no stories to capture.")
  }

  const [axe, settings, fingerprints] = await Promise.all([
    loadAxe(),
    identifySettings(options),
    options.fingerprintStories?.(options.buildDir) ?? null
  ])

  const stabilizers = prepareStabilizers(options.stabilizers)
  const site = await serveSite(options.buildDir, { [AXE_PATH]: axe.source })
  const comparisons = createComparisonPool()
  let session: CaptureSession | undefined

  try {
    const openSession = await runner.open({ browser: BROWSER, launchArgs: CHROMIUM_LAUNCH_ARGS })
    session = openSession
    const environment = await measureEnvironment(await openSession.connect(), openSession.os, BROWSER)
    const { project, branch, commit } = options
    const scope: BaselineScope = { project, branch, commit, environment }
    const manifest = await records.loadBaselines(scope)
    const conditions = { settings, environment, rendererId: openSession.rendererId ?? null }
    const share = part ? takePart(wholePlan, part) : wholePlan

    // Each machine decides about its own share only. Another website can answer one of them and not the other.
    const selection: StorySelection =
      since === undefined
        ? { toCapture: share, unaffected: [], reason: null }
        : await selectStories({
            plan: share,
            modes,
            since,
            conditions,
            fingerprints,
            manifest,
            readFile: (file) => readSiteFile(options.buildDir, file),
            askAgain
          })

    const plan = selection.toCapture
    const needsPrevious = plan.some(({ key }) => !manifest?.entries[key]?.image)
    const earlier = needsPrevious ? await records.findPreviousBaselines(scope) : []
    const findBaseline = createBaselineFinder(manifest, earlier)
    const externalHosts = new Set<string>()
    const externalFiles = createExternalFileLog()
    const surprising = new Set<string>()
    const unreachableHosts = new Set<string>()
    const workers = Math.min(options.workers ?? runner.defaultWorkers, plan.length)

    options.onStart?.({
      total: plan.length,
      workers,
      keys: wholePlan.map(({ key }) => key),
      reason: selection.reason
    })

    const captured = await runQueue({
      // Workers change viewport less often when each mode's stories are next to each other.
      items: plan.toSorted((a, b) => compareText(a.mode, b.mode)),
      workers,
      startWorker: () =>
        startCaptureWorker({
          session: openSession,
          siteUrl: site.url,
          buildDir: options.buildDir,
          projectDir: options.projectDir,
          modes,
          stabilizers,
          timeoutMs: options.timeoutMs,
          accessibility: options.accessibility
            ? {
                axe: { version: axe.version, url: site.url + AXE_PATH },
                // A stabilizer can change what axe finds without leaving a trace that `fingerprintPage` sees.
                cache: options.accessibilityCacheDir
                  ? createFileCache(path.join(options.accessibilityCacheDir, stabilizers.id.slice(0, 8)))
                  : null
              }
            : null,
          blobs: options.blobs,
          comparisons,
          findBaseline,
          onSiteFile(file, key) {
            if (fingerprints?.expects(parseKey(key).storyId, file) === false) {
              surprising.add(key)
            }
          },
          onExternalRequest(host, key) {
            externalHosts.add(host)

            return externalFiles.addRequest(key)
          },
          onUnreachableHost: (host) => unreachableHosts.add(host),
          onResult: options.onResult
        })
    })

    const needsEarlierRuns = captured.some(({ outcome }) => isAgreedChange(outcome))
    const results = needsEarlierRuns ? markKnownUnstable(captured, await records.listRuns(EARLIER_RUNS)) : captured

    const others = [
      ...selection.unaffected.map((story) => takeOverResult(story, since!, findBaseline(story.key))),
      // Every part knows the whole plan, so one of them can report these for all.
      ...(!part || part.index === 1 ? findRemovedStories(manifest, wholePlan) : [])
    ]

    const allResults = [...results, ...others].map(leaveOutDetails).toSorted((a, b) => compareText(a.key, b.key))

    const run: RunRecord = {
      formatVersion: 1,
      id: createRunId(startedAt),
      project,
      branch,
      commit,
      title: options.title,
      author: options.author,
      startedAt: startedAt.toISOString(),
      captureMs: Date.now() - startedAt.getTime(),
      workers,
      environment,
      modes,
      externalHosts: [...externalHosts].toSorted(compareText),
      unreachableHosts: [...unreachableHosts].toSorted(compareText),
      results: allResults,
      passedRules: await describeRules(listPassedRules(allResults)),
      review: null
    }

    if (!part) {
      await records.saveRun(run)
    }

    const captures =
      selection.unaffected.length === 0
        ? saveCaptures({
            run,
            conditions,
            fingerprints,
            requestedFiles: await site.readRequestedFiles(),
            externalFiles,
            surprising
          })
        : null

    await options.onFinish?.(run, captures)

    return run
  } finally {
    await Promise.all([session?.close(), site.close(), comparisons.close()])
  }
}

function findRemovedStories(manifest: BaselineManifest | null, plan: readonly StoryIdentity[]): StoryResult[] {
  const planned = new Set(plan.map(({ key }) => key))

  return Object.entries(manifest?.entries ?? {})
    .filter(([key]) => !planned.has(key))
    .map(([key, baseline]) => {
      const { storyId, mode } = parseKey(key)

      return {
        key,
        storyId,
        title: storyId,
        name: "",
        mode,
        file: null,
        hasTest: false,
        durationMs: 0,
        baseline,
        acceptedViolations: baseline.violations,
        outcome: { status: "removed" },
        decisions: { image: null, violations: null }
      }
    })
}

async function loadAxe(): Promise<{ version: string; source: Uint8Array }> {
  const directory = path.dirname(createRequire(import.meta.url).resolve("axe-core/package.json"))
  const [source, version] = await Promise.all([readFile(path.join(directory, "axe.min.js")), readVersion("axe-core")])

  return { source, version }
}
