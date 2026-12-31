import { partition } from "es-toolkit"
import type { BaselineManifest, CaptureEnvironment } from "../contracts/baselines.ts"
import type { CaptureModes, Viewport } from "../contracts/captureMode.ts"
import type { IgnoredElements } from "../contracts/ignoredElements.ts"
import type { AccessibilityResult, Box, RunRecord, StoryIdentity, StoryResult } from "../contracts/runRecord.ts"
import type { FingerprintResult, StoryFingerprints } from "../contracts/storyFingerprints.ts"
import { hashBytes } from "../hash.ts"
import { mapAhead } from "../mapAhead.ts"
import type { Table, Spool } from "../spool.ts"
import { markNewViolations } from "./accessibility.ts"
import { findSameAnswers, type ExternalAnswer } from "./externalFiles.ts"
import { leaveOutPasses } from "./reviewDetails.ts"
import type { StoryBaseline } from "./storyBaseline.ts"
import type { StoryTrace } from "./storyTrace.ts"

/** Everything but the Storybook that decides how a capture turns out. */
export interface CaptureConditions {
  settings: string
  environment: CaptureEnvironment
  /** Null when the runner can't tell, so that nothing captured under these conditions is ever used again. */
  rendererId: string | null
}

/** What a run that captured every story leaves behind, so that later runs only have to capture what has changed. */
export interface CaptureHeader {
  commit: string
  settings: string
  environment: CaptureEnvironment
  rendererId: string
  /** The fingerprint of what every story loads. */
  shared: string
}

export interface CaptureTables {
  requestedFiles: Table<string | null>
  externalAnswers: Table<ExternalAnswer>
  stories: Table<SavedStory>
}

export function captureTables(spool: Spool): CaptureTables {
  return {
    requestedFiles: spool.table<string | null>(),
    externalAnswers: spool.table<ExternalAnswer>(),
    stories: spool.table<SavedStory>()
  }
}

export type SavedCaptures = CaptureHeader & CaptureTables

export type CaptureFile = CaptureHeader & {
  requestedFiles: [string, string | null][]
  externalAnswers: [string, ExternalAnswer][]
  stories: [string, SavedStory][]
}

export interface SavedStory {
  fingerprint: string
  image: string
  /** The names of what other hosts sent to it. */
  externalAnswers: readonly string[]
  content: Box | null
  /** Only for a story that chose another screen than the one of its mode. */
  viewport?: Viewport
  ignored?: IgnoredElements
  accessibility: Exclude<AccessibilityResult, { status: "failed" }>
}

export interface DecidedStories {
  toCapture: readonly StoryIdentity[]
  /** Stories that can only look the way they did in the saved run. */
  unaffected: readonly StoryIdentity[]
}

export interface StorySelection extends DecidedStories {
  /** Why every story has to be captured, to follow the word "because". Null when some don't, or for no common reason. */
  reason: string | null
  /** What other websites decide, which can take long. Null when they have no say in it. */
  rest: Promise<DecidedStories> | null
}

/**
 * Finds the stories that can look different from a run that captured everything. A story is only left out when all it
 * loads is the same, and that run's image is the approved one. Whenever this isn't certain, every story is captured. So is
 * a flaky story, because it can change although nothing that it loads did. Resolves before other websites have answered.
 */
export async function selectStories(options: {
  plan: readonly StoryIdentity[]
  modes: CaptureModes
  since: SavedCaptures | null
  conditions: CaptureConditions
  fingerprintResult: FingerprintResult
  manifest: BaselineManifest | null
  readFile(this: void, file: string): Promise<Uint8Array | null>
  /** Asks another host for a file the way the browser did, and returns the hash of the answer. Null without a file. */
  askAgain(this: void, answer: ExternalAnswer): Promise<string | null>
}): Promise<StorySelection> {
  const { plan, modes, since, conditions, fingerprintResult, manifest, readFile, askAgain } = options
  const captureAll = (reason: string): StorySelection => ({ toCapture: plan, unaffected: [], reason, rest: null })

  if (conditions.rendererId === null) {
    return captureAll("only a container is sure to draw the others the same way as before")
  }

  // Comes before the earlier run, because without fingerprints no run leaves anything behind for a later one.
  if (!fingerprintResult.fingerprints) {
    return captureAll(fingerprintResult.reason)
  }

  const { fingerprints } = fingerprintResult

  if (!since) {
    return captureAll("no earlier run has captured them all")
  }

  if (since.settings !== conditions.settings) {
    return captureAll("Refracto or its settings changed")
  }

  if (since.environment.id !== conditions.environment.id || since.rendererId !== conditions.rendererId) {
    return captureAll("the browser or the system it runs on changed")
  }

  if (since.shared !== fingerprints.shared) {
    return captureAll("something that all of them load changed")
  }

  for await (const changed of mapAhead(since.requestedFiles.entries(), async ([file, hash]) =>
    hashFile(await readFile(file)) === hash ? null : file
  )) {
    if (changed !== null) {
      return captureAll(`${changed} changed, and it can be part of any story`)
    }
  }

  const toCapture: StoryIdentity[] = []
  const unaffected: StoryIdentity[] = []
  const undecided: StoryIdentity[] = []
  const names = new Set<string>()

  for (const story of plan) {
    const { key, storyId, mode } = story
    const saved = since.stories.get(key)
    const approved = manifest?.entries[key]

    if (
      !saved ||
      saved.image !== approved?.image ||
      approved.flaky ||
      saved.fingerprint !== fingerprintCapture(fingerprints, storyId, modes[mode])
    ) {
      toCapture.push(story)
    } else if (saved.externalAnswers.length) {
      undecided.push(story)

      for (const name of saved.externalAnswers) {
        names.add(name)
      }
    } else {
      unaffected.push(story)
    }
  }

  const askWebsites = async () => {
    const same = await findSameAnswers(names, since.externalAnswers, askAgain)

    const [unchanged, changed] = partition(undecided, ({ key }) =>
      since.stories.get(key)!.externalAnswers.every((name) => same.has(name))
    )

    return { unaffected: unchanged, toCapture: changed }
  }

  return { toCapture, unaffected, reason: null, rest: undecided.length ? askWebsites() : null }
}

/** Gives a story the result of the run that it hasn't changed since. */
export function takeOverResult(
  identity: StoryIdentity,
  { commit, stories }: SavedCaptures,
  { baseline, acceptedViolations }: StoryBaseline
): StoryResult {
  const { image, content, ignored, accessibility, viewport } = stories.get(identity.key)!

  return {
    ...identity,
    durationMs: 0,
    ...(viewport && { viewport }),
    unchangedSince: commit,
    baseline,
    acceptedViolations,
    outcome: {
      status: "captured",
      visual: { status: "unchanged", image, unstable: false },
      // Someone may have accepted violations in the meantime.
      accessibility:
        accessibility.status === "checked"
          ? {
              ...accessibility,
              reused: true,
              violations: markNewViolations(accessibility.violations, acceptedViolations)
            }
          : accessibility,
      content,
      ...(ignored && { ignored })
    },
    decisions: { image: null, violations: null }
  }
}

/** Keeps what later runs need. Returns null when they couldn't be certain of it. */
export function saveCaptures(options: {
  run: Pick<RunRecord, "commit" | "modes"> & { results: Iterable<StoryResult> }
  conditions: CaptureConditions
  fingerprints: StoryFingerprints | null
  /** The hash of each file a story asked for, by path. Null for a file that isn't there. */
  requestedFiles: ReadonlyMap<string, string | null>
  /** What each captured story loaded, by its key. */
  traces: Pick<Table<StoryTrace>, "get" | "values">
  tables: CaptureTables
}): SavedCaptures | null {
  const { run, conditions, fingerprints, requestedFiles, traces, tables } = options
  const { settings, environment, rendererId } = conditions

  if (!fingerprints || rendererId === null) {
    return null
  }

  const seenFiles = new Set<string>()

  for (const trace of traces.values()) {
    for (const file of trace.files) {
      seenFiles.add(file)
    }

    for (const [name, answer] of Object.entries(trace.externalAnswers ?? {})) {
      if (!tables.externalAnswers.has(name)) {
        tables.externalAnswers.set(name, answer)
      }
    }
  }

  const storyIds = [...fingerprints.stories.keys()]

  // A page doesn't report the script of a service worker. When no story should ask for such a file, any of them can depend
  // on it.
  const hasUnknownFile = [...requestedFiles.keys()].some(
    (file) => !seenFiles.has(file) && !storyIds.some((storyId) => fingerprints.expects(storyId, file))
  )

  for (const { key, storyId, mode, viewport, outcome } of run.results) {
    const fingerprint = fingerprintCapture(fingerprints, storyId, run.modes[mode])
    const { externalAnswers = null, files = [] } = traces.get(key) ?? {}
    // It asked for a file that nobody expected it to, so its fingerprint isn't complete.
    const isSurprising = hasUnknownFile || files.some((file) => !fingerprints.expects(storyId, file))

    if (outcome.status !== "captured" || fingerprint === null || !externalAnswers || isSurprising) {
      continue
    }

    const { visual, content, ignored, accessibility } = outcome

    if (visual.unstable || accessibility.status === "failed") {
      continue
    }

    tables.stories.set(key, {
      fingerprint,
      image: visual.image,
      externalAnswers: Object.keys(externalAnswers),
      content,
      ...(viewport && { viewport }),
      ...(ignored && { ignored }),
      accessibility: leaveOutPasses(accessibility)
    })
  }

  for (const [file, hash] of requestedFiles) {
    if (!fingerprints.covers(file)) {
      tables.requestedFiles.set(file, hash)
    }
  }

  return { commit: run.commit, settings, environment, rendererId, shared: fingerprints.shared, ...tables }
}

export type CapturesToWrite = CaptureHeader & {
  [Key in keyof CaptureTables]: Pick<CaptureTables[Key], "entries">
}

function concatenate<Value>(parts: readonly Table<Value>[]) {
  return {
    *entries() {
      for (const part of parts) {
        yield* part.entries()
      }
    }
  }
}

/** Joins what several machines kept of the same run. Returns null if any of them couldn't, or if they don't agree. */
export function joinSavedCaptures(parts: readonly (SavedCaptures | null)[]): CapturesToWrite | null {
  const saved = parts.filter((part) => part !== null)
  const [first] = saved
  const agree = (read: (part: SavedCaptures) => string) => new Set(saved.map(read)).size === 1

  return first &&
    saved.length === parts.length &&
    agree(({ settings }) => settings) &&
    agree(({ rendererId }) => rendererId)
    ? {
        ...first,
        requestedFiles: concatenate(saved.map((part) => part.requestedFiles)),
        externalAnswers: concatenate(saved.map((part) => part.externalAnswers)),
        stories: concatenate(saved.map((part) => part.stories))
      }
    : null
}

function fingerprintCapture(
  fingerprints: StoryFingerprints,
  storyId: string,
  mode: CaptureModes[string] | undefined
): string | null {
  const story = fingerprints.stories.get(storyId)

  return story === undefined || mode === undefined ? null : hashBytes(JSON.stringify([story, mode]))
}

export function hashFile(bytes: Uint8Array | null): string | null {
  return bytes && hashBytes(bytes)
}
