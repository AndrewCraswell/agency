import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import path from "node:path"
import type { BaselineManifest, BaselineScope } from "../contracts/baselines.ts"
import type { BlobStore } from "../contracts/blobStore.ts"
import type { CaptureModes } from "../contracts/captureMode.ts"
import type { BrowserName, CaptureRunner, CaptureSession } from "../contracts/captureRunner.ts"
import type { RecordStore } from "../contracts/recordStore.ts"
import type { Author, RunRecord, StoryIdentity, StoryResult } from "../contracts/runRecord.ts"
import { AXE_PATH, createFileCache } from "./accessibility.ts"
import { measureEnvironment } from "./captureEnvironment.ts"
import { compareText, parseKey, planCaptures } from "./capturePlan.ts"
import { startCaptureWorker } from "./captureWorker.ts"
import { createComparisonPool } from "./comparisonPool.ts"
import { isAgreedChange, markKnownUnstable } from "./knownUnstable.ts"
import { runQueue } from "./queue.ts"
import { CHROMIUM_LAUNCH_ARGS } from "./renderingProfile.ts"
import { createRunId, takePart, type RunPart } from "./runParts.ts"
import { serveSite } from "./siteServer.ts"
import { findStoryBaseline } from "./storyBaseline.ts"
import { readStories } from "./storybookBuild.ts"

const BROWSER: BrowserName = "chromium"

/** How many saved runs to search for unstable stories. Each one is read from disk whole. */
const EARLIER_RUNS = 50

export interface RunOptions {
  project: string
  branch: string
  commit: string
  title: string | null
  author: Author | null
  /** The finished Storybook. */
  buildDir: string
  modes: CaptureModes
  /** Uses the runner's own default when not set. */
  workers?: number
  /** Captures only this share of the stories. The result isn't a whole run, so it isn't saved as one. */
  part?: RunPart
  timeoutMs: number
  accessibility: boolean
  /** Where to keep accessibility results between runs, or null to check every story again. */
  accessibilityCacheDir: string | null
  runner: CaptureRunner
  blobs: BlobStore
  records: RecordStore
  /** `keys` names every capture of the whole run, even when this is one part of it. */
  onStart?(plan: { total: number; workers: number; keys: readonly string[] }): void
  /** Receives each result as it finishes, before the run looks for stories that earlier runs found unstable. */
  onResult?(result: StoryResult): void
  /**
   * Receives the saved run before the browsers close. Chromium closes with low-priority threads, so when other programs
   * use the whole processor, that can take longer than the captures.
   */
  onFinish?(run: RunRecord): Promise<void>
}

/** Captures every story, compares it with its baseline, and saves the run. */
export async function runStorybook(options: RunOptions): Promise<RunRecord> {
  const { modes, part, records, runner } = options
  const startedAt = new Date()
  const wholePlan = planCaptures(await readStories(options.buildDir), modes)

  if (wholePlan.length === 0) {
    throw new Error("This Storybook has no stories to capture.")
  }

  const plan = part ? takePart(wholePlan, part) : wholePlan

  const axe = await loadAxe()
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
    const needsPrevious = plan.some(({ key }) => !manifest?.entries[key]?.image)
    const earlier = needsPrevious ? await records.findPreviousBaselines(scope) : []
    const externalHosts = new Set<string>()
    const unreachableHosts = new Set<string>()
    const workers = Math.min(options.workers ?? runner.defaultWorkers, plan.length)

    options.onStart?.({ total: plan.length, workers, keys: wholePlan.map(({ key }) => key) })

    const captured = await runQueue({
      // Workers change viewport less often when each mode's stories are next to each other.
      items: plan.toSorted((a, b) => compareText(a.mode, b.mode)),
      workers,
      startWorker: () =>
        startCaptureWorker({
          session: openSession,
          siteUrl: site.url,
          modes,
          timeoutMs: options.timeoutMs,
          accessibility: options.accessibility
            ? {
                axe: { version: axe.version, url: site.url + AXE_PATH },
                cache: options.accessibilityCacheDir ? createFileCache(options.accessibilityCacheDir) : null
              }
            : null,
          blobs: options.blobs,
          comparisons,
          findBaseline: (key) => findStoryBaseline(key, manifest, earlier),
          onExternalHost: (host) => externalHosts.add(host),
          onUnreachableHost: (host) => unreachableHosts.add(host),
          onResult: options.onResult
        })
    })

    const needsEarlierRuns = captured.some(({ outcome }) => isAgreedChange(outcome))
    const results = needsEarlierRuns ? markKnownUnstable(captured, await records.listRuns(EARLIER_RUNS)) : captured

    // Every part knows the whole plan, so one of them can report these for all.
    const removed = !part || part.index === 1 ? findRemovedStories(manifest, wholePlan) : []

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
      results: [...results, ...removed].toSorted((a, b) => compareText(a.key, b.key)),
      review: null
    }

    if (!part) {
      await records.saveRun(run)
    }

    await options.onFinish?.(run)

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
  const [source, manifest] = await Promise.all([
    readFile(path.join(directory, "axe.min.js")),
    readFile(path.join(directory, "package.json"), "utf8")
  ])

  return { source, version: (JSON.parse(manifest) as { version: string }).version }
}
