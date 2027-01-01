import { once, chunk } from "es-toolkit"
import { DEFAULT_CHECKS, type Checks } from "../checks.ts"
import type { BaselineManifest, BaselineScope } from "../contracts/baselines.ts"
import type { BlobStore } from "../contracts/blobStore.ts"
import { browserForMode, selectedBrowsers } from "../contracts/browserModes.ts"
import type { BrowserCounts, CaptureFarm, FarmSession } from "../contracts/captureFarm.ts"
import type { CaptureModes } from "../contracts/captureMode.ts"
import { parseKey } from "../contracts/captureMode.ts"
import type { CaptureRunner } from "../contracts/captureRunner.ts"
import type { RecordStore } from "../contracts/recordStore.ts"
import type { Author, RunRecord, StoryIdentity, StoryResult } from "../contracts/runRecord.ts"
import type { SlicedRun } from "../contracts/slicedRun.ts"
import type { StabilizerSettings } from "../contracts/stabilizer.ts"
import { mapAhead } from "../mapAhead.ts"
import { countSettled } from "../review/local/findOpenViolations.ts"
import { isSettled } from "../settledStories.ts"
import { groupStories, openSlices, readsAll } from "../slicedRun.ts"
import { createSpool } from "../spool.ts"
import { describeRules } from "./accessibility.ts"
import { prepareChecks, type UnstableRun } from "./applyChecks.ts"
import { baselineImages } from "./baselineImages.ts"
import type { CaptureCrew } from "./captureCrew.ts"
import { captureResults } from "./capturedResults.ts"
import { compareText, planCaptures } from "./capturePlan.ts"
import { identifySettings } from "./captureSettings.ts"
import { askAgain } from "./externalFiles.ts"
import { openFarmCrew, type SentToFarm } from "./farmCrew.ts"
import { fingerprintStories } from "./finishedFiles/fingerprintStories.ts"
import { isAgreedChange, findKnownUnstable } from "./knownUnstable.ts"
import { openLocalCrew } from "./localCrew.ts"
import { publishMeasuredRun } from "./measurePictures.ts"
import { pickNamedStories } from "./namedStories.ts"
import { selectRenderer, verifyRenderer } from "./rendererManifest.ts"
import { leaveOutDetails, listPassedRules } from "./reviewDetails.ts"
import { createRunId, takePart, type RunPart } from "./runParts.ts"
import { readSiteFile } from "./siteServer.ts"
import type { StoryBaseline } from "./storyBaseline.ts"
import { createBaselineFinder } from "./storyBaseline.ts"
import { readStories } from "./storybookBuild.ts"
import {
  hashFile,
  candidateImages,
  reuseChecks,
  saveCaptures,
  selectStories,
  takeOverResult,
  type DecidedStories,
  type SavedCaptures,
  type SavedVersion,
  captureTables,
  type StorySelection
} from "./storySelection.ts"
import type { StoryTrace } from "./storyTrace.ts"

/** How many saved runs to search for unstable stories. */
const EARLIER_RUNS = 50

export interface RunOptions<Finished = void> {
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
   * Captures only these stories, each named by its ID or by its ID and mode. The saved run says so, because it knows
   * nothing about the others.
   */
  onlyStories?: readonly string[]
  /**
   * Captures only the stories that can look different from what this run captured, and takes over the results of the
   * others. Null when there is none, which captures every story. So does leaving it out.
   */
  onlyChangedSince?: SavedCaptures | null
  timeoutMs: number
  /** What the project adds to the built-in stabilizers, and which of them it turns off. */
  stabilizers: StabilizerSettings
  accessibility: boolean
  /** Where to keep accessibility results between runs, or null to check every story again. */
  accessibilityCacheDir: string | null
  runner: CaptureRunner
  /** Opens the farm when the finished Storybook is ready to upload. */
  renderer?: CaptureFarm["renderer"]
  farm?: (counts: BrowserCounts) => Promise<FarmSession>
  blobs: BlobStore
  records: RecordStore
  /** What the project's settings let pass. Nothing when left out. */
  checks?: Checks
  /** The runs before this one, the newest first, to find stories that are often unstable. */
  unstableRuns?: readonly UnstableRun[]
  onStart?(plan: RunPlan): void
  /** Receives each result as it finishes, before the run looks for stories that earlier runs found unstable. */
  onResult?(this: void, result: StoryResult): void
  /**
   * Receives the saved run before the browsers close. Chromium closes with low-priority threads, so when other programs
   * use the whole processor, that can take longer than the captures. `captures` is what later runs can start from, or
   * null when the inputs could not be verified or the run named individual stories.
   */
  onFinish(run: SlicedRun, captures: SavedCaptures | null): Promise<Finished>
}

export interface RunPlan {
  /** How many captures this machine takes. */
  total: number
  workers: number
  /** Every story and mode of the whole run, even when this is one part of it. Only the named ones when there are names. */
  keys: readonly string[]
  /** How many stories and modes those are. */
  stories: number
  modes: number
  /** Why `onlyChangedSince` left out nothing, to follow the word "because". */
  reason: string | null
}

/** Captures the stories, compares each one with its baseline, and saves the run. */
export async function runStorybook<Finished>(options: RunOptions<Finished>): Promise<Finished> {
  const { buildDir, modes, onlyChangedSince: since, onlyStories, part, records, onResult } = options

  const letPass = prepareChecks(options.checks ?? DEFAULT_CHECKS, options.unstableRuns)

  const startedAt = new Date()
  const everyStory = planCaptures(await readStories(buildDir), modes)

  if (everyStory.length === 0) {
    throw new Error("This Storybook has no stories to capture.")
  }

  const wholePlan = onlyStories ? pickNamedStories(everyStory, onlyStories) : everyStory

  // Reading all code of a large Storybook keeps this program busy for seconds, and nothing gets sent in that time. So a farm
  // first gets what it can work with. After an earlier run, the code decides which stories that is.
  const readCode = once(() => fingerprintStories(buildDir))
  // It only says what a later run can leave out, and nothing starts from a run of named stories.
  const needsCode = !onlyStories
  const neededFirst: SentToFarm = since === undefined ? "stories" : "storybook"

  function onSent(what: SentToFarm) {
    if (needsCode && what === neededFirst) {
      // A failure counts once someone needs the result.
      readCode().catch(() => undefined)
    }
  }

  const share = part ? takePart(wholePlan, part) : wholePlan
  const { farm, blobs } = options
  const settingsReady = identifySettings(options)
  const manifestReady = farm && options.renderer ? options.renderer() : Promise.resolve(null)

  const lookup =
    since && blobs.inventory ? blobs.inventory(candidateImages(since, share)).catch(() => () => false) : null

  const reuseStore = lookup ? { ...blobs, inventory: () => lookup } : blobs

  // Do not wait for the farm to begin fingerprinting an incremental build.
  if (needsCode && (!farm || since)) {
    readCode().catch(() => undefined)
  }

  let crew: CaptureCrew | undefined
  using data = createSpool()
  const traces = data.table<StoryTrace>()
  const resultsOnDisk = captureResults()

  try {
    const [settings, deployed] = await Promise.all([settingsReady, manifestReady])
    const expected = deployed && selectRenderer(deployed, selectedBrowsers(modes))
    const defer = !!(expected && farm && since)

    if (!defer) {
      crew = farm ? await openFarmCrew(farm, { ...options, onSent, captures: wholePlan }) : await openLocalCrew(options)

      if (deployed && expected) {
        verifyRenderer(deployed, selectedBrowsers(modes), crew)
      }
    }

    const identity = expected ?? crew

    if (!identity) {
      throw new Error("The capture environment is unavailable.")
    }

    const { environment, rendererId } = identity
    const { project, branch, commit } = options
    const scope: BaselineScope = { project, branch, commit, environment }
    const checksRemovals = !onlyStories && (!part || part.index === 1)
    const manifest = await records.loadBaselines(scope, checksRemovals ? undefined : share.map(({ key }) => key))
    const conditions = { settings, environment, rendererId }
    const selected = data.table<SavedVersion>()

    // Each machine decides about its own share only. Another website can answer one of them and not the other.
    let selection: StorySelection =
      since === undefined
        ? { toCapture: share, unaffected: [], reason: null, rest: null }
        : await selectStories({
            plan: share,
            modes,
            since,
            conditions,
            fingerprintResult: await readCode(),
            manifest,
            selected,
            ...reuseChecks(reuseStore, records, scope, share, manifest),
            readFile: (file) => readSiteFile(buildDir, file),
            askAgain
          })

    if (defer && farm && deployed) {
      // External answers can add work in a different browser. Resolve them before sizing the farm.
      if (selection.rest) {
        const later = await selection.rest
        selection = {
          ...selection,
          rest: null,
          toCapture: [...selection.toCapture, ...later.toCapture],
          unaffected: [...selection.unaffected, ...later.unaffected]
        }
      }

      if (selection.toCapture.length) {
        crew = await openFarmCrew(farm, { ...options, onSent, captures: selection.toCapture, activeOnly: true })
        verifyRenderer(deployed, [...new Set(selection.toCapture.map((item) => browserForMode(item.mode)))], crew)
      }
    }

    // Only missing pictures need older environments. Keep the chosen look, not every version of each baseline.
    const missing = selection.toCapture.flatMap(({ key }) => (manifest?.entries[key]?.image ? [] : [key]))
    const previous = data.table<StoryBaseline>()

    for (const keys of chunk(missing, 2000)) {
      const earlier = await records.findPreviousBaselines(scope, keys)

      if (earlier.length) {
        const find = createBaselineFinder(manifest, earlier)

        for (const key of keys) {
          previous.set(key, find(key))
        }
      }
    }

    const current = createBaselineFinder(manifest, [])
    const findBaseline = (key: string) => previous.get(key) ?? current(key)

    // Workers change viewport less often when each mode's stories are next to each other.
    const planStories = (stories: readonly StoryIdentity[]) => stories.toSorted((a, b) => compareText(a.mode, b.mode))

    /** Says what the run captures, once that is known. */
    const start = ({ toCapture, unaffected }: DecidedStories) => {
      const total = selection.toCapture.length + toCapture.length
      const workers = crew?.countWorkers(total) ?? 0
      options.onStart?.({
        total,
        workers,
        keys: wholePlan.map(({ key }) => key),
        stories: new Set(wholePlan.map(({ storyId }) => storyId)).size,
        modes: new Set(wholePlan.map(({ mode }) => mode)).size,
        reason: selection.reason
      })

      return { workers, rest: planStories(toCapture), unaffected: [...selection.unaffected, ...unaffected] }
    }

    const starting = (selection.rest ?? Promise.resolve({ toCapture: [], unaffected: [] })).then(start)

    const { keep } = resultsOnDisk
    const wanted = new Set<string>()

    const record = (result: StoryResult) => {
      keep(result)

      if (isAgreedChange(result.outcome)) {
        wanted.add(result.key + " " + result.outcome.visual.baseline)
      }
    }

    const captured = crew
      ? await crew.capture(planStories(selection.toCapture), {
          traces,
          findBaseline,
          rest: selection.rest && starting.then(({ rest }) => rest),
          onResult(result) {
            record(result)
            onResult?.(letPass(result))
          }
        })
      : { requestedFiles: new Set<string>() }

    const { unaffected, workers } = await starting

    for (const story of unaffected) {
      record(takeOverResult(story, since!, findBaseline(story.key), selected.get(story.key)))
    }

    if (checksRemovals) {
      for (const removed of findRemovedStories(manifest, wholePlan)) {
        keep(removed)
      }
    }

    const mark = await findKnownUnstable(wanted, wanted.size ? await records.openRuns(EARLIER_RUNS) : [])
    const { compared, batches } = resultsOnDisk.sort(mark)
    const prepare = (result: StoryResult) => leaveOutDetails(letPass(result))

    const rules = new Set<string>()
    let settledIssues = 0

    for (const results of batches(prepare)) {
      for (const rule of listPassedRules(results)) {
        rules.add(rule)
      }

      for (const group of groupStories({ results })) {
        if (isSettled(group)) {
          settledIssues += countSettled(group)
        }
      }
    }

    const externalHosts = new Set<string>()
    const unreachableHosts = new Set<string>()

    for (const trace of traces.values()) {
      for (const host of trace.externalHosts) {
        externalHosts.add(host)
      }

      for (const host of trace.unreachableHosts) {
        unreachableHosts.add(host)
      }
    }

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
      externalHosts: [...externalHosts].sort(compareText),
      unreachableHosts: [...unreachableHosts].sort(compareText),
      ...(onlyStories && { onlyStories }),
      results: [],
      passedRules: await describeRules(rules),
      review: null
    }

    const read = async function* () {
      for (const results of batches(prepare)) {
        yield { ...run, results }
      }
    }

    if (!part) {
      const images = await baselineImages(options.blobs, run, async () => manifest)
      await publishMeasuredRun(records, images, run, read)
    }

    const captures = !onlyStories
      ? saveCaptures({
          // A later run can have other settings, so it needs to know what the stories really looked like.
          run: { commit, modes, results: compared() },
          conditions,
          fingerprints: (await readCode()).fingerprints,
          requestedFiles: await readFiles(captured.requestedFiles, buildDir),
          traces,
          since: selection.reason === null ? since : null,
          tables: captureTables(data)
        })
      : null

    const slices = openSlices({ head: run, ...readsAll(read, run), countSettledIssues: () => settledIssues })

    return await options.onFinish(slices, captures)
  } finally {
    try {
      resultsOnDisk.close()
    } finally {
      await crew?.close()
    }
  }
}

async function readFiles(files: ReadonlySet<string>, buildDir: string) {
  const hashes = new Map<string, string | null>()

  for await (const [file, hash] of mapAhead(
    files.values(),
    async (file) => [file, hashFile(await readSiteFile(buildDir, file))] as const
  )) {
    hashes.set(file, hash)
  }

  return hashes
}

function* findRemovedStories(manifest: BaselineManifest | null, plan: readonly StoryIdentity[]) {
  const planned = new Set(plan.map(({ key }) => key))

  const entries = manifest?.entries ?? {}

  for (const key in entries) {
    if (Object.hasOwn(entries, key) && !planned.has(key)) {
      const baseline = entries[key]!
      const { storyId, mode } = parseKey(key)
      yield {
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
      } satisfies StoryResult
    }
  }
}
