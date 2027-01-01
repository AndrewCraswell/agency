import { chunk, isEqual, once, partition } from "es-toolkit"
import type { BaselineManifest, BaselineScope, CaptureEnvironment } from "../contracts/baselines.ts"
import type { BlobStore } from "../contracts/blobStore.ts"
import type { CaptureModes, Viewport } from "../contracts/captureMode.ts"
import type { IgnoredElements } from "../contracts/ignoredElements.ts"
import type { RecordStore } from "../contracts/recordStore.ts"
import type {
  AccessibilityResult,
  Box,
  RunRecord,
  StoryIdentity,
  StoryResult,
  VisualResult
} from "../contracts/runRecord.ts"
import type { FingerprintResult, StoryFingerprints } from "../contracts/storyFingerprints.ts"
import type { TestRecord } from "../contracts/testRecord.ts"
import { hashBytes } from "../hash.ts"
import { mapAhead } from "../mapAhead.ts"
import type { Table, Spool } from "../spool.ts"
import { markNewViolations } from "./accessibility.ts"
import { imagePresence } from "./blobs.ts"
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

/** What a run leaves behind, so that later runs only have to capture what has changed. */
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

// A bounded history lets a revert reuse its original result without retaining every build.
export const EARLIER_CAPTURES = 3

export interface SavedStory extends SavedVersion {
  earlier?: readonly SavedVersion[]
}

export interface SavedVersion {
  origin?: string
  pending?: Exclude<VisualResult, { status: "unchanged" }>
  test?: TestRecord
  approvedIgnored?: IgnoredElements
  fingerprint: string
  image: string
  pictureSize?: Viewport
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

/** Include revert history and both sides of comparisons. A missing candidate always requires capture. */
export function candidateImages(since: SavedCaptures, plan: readonly StoryIdentity[]) {
  const hashes = new Set<string>()

  for (const { key } of plan) {
    const story = since.stories.get(key)

    if (!story) {
      continue
    }

    for (const item of [story, ...(story.earlier ?? [])]) {
      hashes.add(item.image)

      if (item.ignored) {
        hashes.add(item.ignored.image)
      }

      if (item.approvedIgnored) {
        hashes.add(item.approvedIgnored.image)
      }

      if (item.pending?.status === "changed") {
        hashes.add(item.pending.baseline)
      }
    }
  }

  return [...hashes]
}

/** Fetch previous environments in batches only if a new picture could be reused. */
export function reuseChecks(
  blobs: BlobStore,
  records: RecordStore,
  scope: BaselineScope,
  plan: readonly StoryIdentity[],
  manifest: BaselineManifest | null
) {
  const previous = once(async () => {
    const missing = plan.flatMap(({ key }) => (manifest?.entries[key]?.image ? [] : [key]))
    const found = new Set<string>()

    for (const keys of chunk(missing, 2000)) {
      for (const { entries } of await records.findPreviousBaselines(scope, keys)) {
        for (const key of keys) {
          if (entries[key]) {
            found.add(key)
          }
        }
      }
    }

    return found
  })

  return {
    // Both approved and pending results already carry their image hashes. A cache eviction still needs a capture.
    hasImage: imagePresence(blobs),
    hasPrevious: async (key: string) => (await previous()).has(key)
  }
}

/**
 * Reuse only matching inputs. Pending changes keep their comparison against the same baseline and still need review.
 * External answers are verified before their stories are released.
 */
export async function selectStories(options: {
  plan: readonly StoryIdentity[]
  modes: CaptureModes
  since: SavedCaptures | null
  conditions: CaptureConditions
  fingerprintResult: FingerprintResult
  manifest: BaselineManifest | null
  readFile(this: void, file: string): Promise<Uint8Array | null>
  /** A verified manifest can outlive the images in a separate cache. */
  hasImage(this: void, hash: string): Promise<boolean>
  /** New stories with an earlier environment need a fresh comparison. */
  hasPrevious?(this: void, key: string): Promise<boolean>
  selected?: Table<SavedVersion>
  /** Asks another host for a file the way the browser did, and returns the hash of the answer. Null without a file. */
  askAgain(this: void, answer: ExternalAnswer): Promise<string | null>
}): Promise<StorySelection> {
  const { plan, modes, since, conditions, fingerprintResult, manifest, readFile, askAgain } = options
  const captureAll = (reason: string): StorySelection => ({ toCapture: plan, unaffected: [], reason, rest: null })

  if (!conditions.rendererId || conditions.rendererId === "unknown") {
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

  const candidates = mapAhead(plan.values(), async (story) => {
    const { key, storyId, mode } = story
    const last = since.stories.get(key)
    const fingerprint = fingerprintCapture(fingerprints, storyId, modes[mode])

    const saved =
      last?.fingerprint === fingerprint ? last : last?.earlier?.find((entry) => entry.fingerprint === fingerprint)

    const approved = manifest?.entries[key]

    if (!saved || approved?.flaky) {
      return { story }
    }

    if (approved?.image === saved.image && isEqual(approved.ignored, saved.ignored)) {
      if (!(await options.hasImage(saved.image)) || (saved.ignored && !(await options.hasImage(saved.ignored.image)))) {
        return { story }
      }

      return { story, saved }
    }

    const pending = saved.pending

    if (!pending || pending.image !== saved.image || pending.unstable !== false) {
      return { story }
    }

    const images = [saved.image]

    if (saved.ignored) {
      images.push(saved.ignored.image)
    }

    if (pending.status === "changed") {
      if (
        pending.baseline !== approved?.image ||
        !isEqual(approved.ignored, saved.approvedIgnored) ||
        pending.comparison.status !== "different"
      ) {
        return { story }
      }

      images.push(pending.baseline)

      if (approved.ignored) {
        images.push(approved.ignored.image)
      }
    } else if (pending.previous || approved?.image || !options.hasPrevious || (await options.hasPrevious(key))) {
      return { story }
    }

    for (const image of images) {
      if (!(await options.hasImage(image))) {
        return { story }
      }
    }

    return { story, saved }
  })

  for await (const { story, saved } of candidates) {
    if (saved) {
      options.selected?.set(story.key, saved)
    }

    if (!saved) {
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
      (options.selected?.get(key) ?? since.stories.get(key)!).externalAnswers.every((name) => same.has(name))
    )

    return { unaffected: unchanged, toCapture: changed }
  }

  return { toCapture, unaffected, reason: null, rest: undecided.length ? askWebsites() : null }
}

/** Gives a story the result of the run that it hasn't changed since. */
export function takeOverResult(
  identity: StoryIdentity,
  { commit, stories }: SavedCaptures,
  { baseline, acceptedViolations }: StoryBaseline,
  saved: SavedVersion = stories.get(identity.key)!
): StoryResult {
  const { image, content, ignored, accessibility, viewport, test, pending } = saved

  return {
    ...identity,
    durationMs: 0,
    ...(viewport && { viewport }),
    unchangedSince: saved.origin ?? commit,
    baseline,
    acceptedViolations,
    outcome: {
      status: "captured",
      ...(saved.pictureSize && { pictureSize: saved.pictureSize }),
      visual: pending && image !== baseline?.image ? pending : { status: "unchanged", image, unstable: false },
      ...(test && { test }),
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
  /** Only supplied after verifying the earlier run’s shared inputs. */
  since?: SavedCaptures | null
}): SavedCaptures | null {
  const { run, conditions, fingerprints, requestedFiles, traces, tables } = options
  const { settings, environment, rendererId } = conditions

  if (!fingerprints || !rendererId || rendererId === "unknown") {
    return null
  }

  const { since } = options

  if (since) {
    for (const [file, hash] of since.requestedFiles.entries()) {
      tables.requestedFiles.set(file, hash)
    }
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

  for (const { key, storyId, mode, viewport, outcome, baseline, unchangedSince, isFlaky } of run.results) {
    const fingerprint = fingerprintCapture(fingerprints, storyId, run.modes[mode])
    const last = since?.stories.get(key)
    const reused = unchangedSince !== undefined
    const trace = traces.get(key)
    const files = trace?.files ?? []
    const externalAnswers = trace?.externalAnswers
    // It asked for a file that nobody expected it to, so its fingerprint isn't complete.
    const isSurprising = hasUnknownFile || files.some((file) => !fingerprints.expects(storyId, file))

    if (
      outcome.status !== "captured" ||
      fingerprint === null ||
      (!externalAnswers && !reused) ||
      isSurprising ||
      isFlaky
    ) {
      continue
    }

    const { visual, content, ignored, accessibility } = outcome

    if (visual.unstable || outcome.test?.failure || outcome.test?.isUnfinished || accessibility.status === "failed") {
      continue
    }

    const earlier: SavedVersion[] = []

    if (last) {
      const { earlier: older = [], ...latest } = last

      for (const version of [latest, ...older]) {
        if (
          version.fingerprint !== fingerprint &&
          !version.externalAnswers.length &&
          earlier.length < EARLIER_CAPTURES
        ) {
          earlier.push({ ...version, origin: version.origin ?? since?.commit })
        }
      }
    }

    // Earlier versions never carry external dependencies. Only the most recent one can need them.
    const previousNames = last?.fingerprint === fingerprint ? last.externalAnswers : []
    const names = reused ? previousNames : Object.keys(externalAnswers ?? {})

    if (reused && since) {
      for (const name of names) {
        const answer = since.externalAnswers.get(name)

        if (answer) {
          tables.externalAnswers.set(name, answer)
        }
      }
    }

    tables.stories.set(key, {
      ...(earlier.length && { earlier }),
      ...(reused && { origin: unchangedSince }),
      ...(visual.status !== "unchanged" && { pending: visual }),
      ...(baseline?.ignored && { approvedIgnored: baseline.ignored }),
      ...(outcome.test && { test: outcome.test }),
      fingerprint,
      image: visual.image,
      ...(outcome.pictureSize && { pictureSize: outcome.pictureSize }),
      externalAnswers: names,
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
    agree(({ shared }) => shared) &&
    agree(({ environment }) => environment.id) &&
    agree(({ commit }) => commit) &&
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
