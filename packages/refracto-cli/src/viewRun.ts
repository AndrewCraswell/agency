import { stripVTControlCharacters } from "node:util"
import type { BlobStore } from "@better-apps/refracto/contracts/blobStore"
import type { ReviewReason } from "@better-apps/refracto/contracts/reporter"
import type { RunRecord, StoryResult } from "@better-apps/refracto/contracts/runRecord"
import { readBlob } from "@better-apps/refracto/engine/blobs"
import {
  hasKnownFailure,
  hasNewViolations,
  isSetAside,
  listReasons,
  needsReview,
  type ReviewPart
} from "@better-apps/refracto/engine/gate"
import { readPng } from "@better-apps/refracto/engine/pngFiles"
import { plural } from "@better-apps/refracto/plural"
import { findComparison } from "@better-apps/refracto/review/local/describeChanges"
import { findLooks } from "@better-apps/refracto/review/local/findPictures"
import { limitAsync, sortBy, uniqBy } from "es-toolkit"
import { listBlockingIssues } from "./issues.ts"
import { measureDifference } from "./measureDifference.ts"
import { STATE_ORDER, type OpenStory, type StateCounts, type StoryState } from "./screens/drawResult.ts"
import type { RunOrigin } from "./screens/drawStatus.ts"
import type { Pixels } from "./terminal/scalePicture.ts"

const PICTURES_AT_ONCE = 4

const MINUTE_MS = 60_000
const MINUTES_IN_HOUR = 60
const HOURS_IN_DAY = 24

const PARTS: readonly ReviewPart[] = ["image", "violations"]

export interface StoryInRun {
  story: Omit<OpenStory, "picture">
  /** The result in the mode that changed the most, whose picture stands for the story. */
  shown: StoryResult
}

export interface RunView {
  counts: StateCounts
  /** The stories that keep the run from passing, the most urgent one first. */
  open: readonly StoryInRun[]
}

/** Sorts the stories of a run by what someone has to do about them. */
export function viewRun({ results }: Pick<RunRecord, "results">): RunView {
  const stories = [...Map.groupBy(results, ({ storyId }) => storyId).values()]
  const counts: Partial<Record<StoryState, number>> = {}

  const open = stories.flatMap((modes) => {
    const states = findStates(modes)
    const first = states[0]!
    counts[first] = (counts[first] ?? 0) + 1

    return modes.some(isOpen) ? [viewStory(modes, states)] : []
  })

  return { counts, open: orderStories(open) }
}

export function orderStories(open: StoryInRun[]): StoryInRun[] {
  return sortBy(open, [({ story }) => STATE_ORDER.indexOf(story.states[0]!), ({ story }) => -(story.share ?? 0)])
}

/** Adds the pictures of the first stories. */
export async function addPictures(
  stories: readonly StoryInRun[],
  blobs: BlobStore,
  count: number
): Promise<OpenStory[]> {
  const read = limitAsync((result: StoryResult) => readPicture(result, blobs), PICTURES_AT_ONCE)

  return Promise.all(
    stories.map(async ({ story, shown }, index) => ({ ...story, picture: index < count ? await read(shown) : null }))
  )
}

/** Returns null for a picture that isn't on this computer. */
export async function readPicture(result: StoryResult, blobs: BlobStore): Promise<Pixels | null> {
  const { before, after } = findLooks(result)
  const look = after ?? before
  const bytes = look && (await readBlob(blobs, look.image))

  return bytes && readPng(bytes)
}

export function describeOrigin({ title, project, branch, author, startedAt }: RunRecord, now: Date): RunOrigin {
  const details = [branch, ...(author ? [author.name] : [])]

  // Only a commit has a title.
  return { title: firstLine(title ?? project), details: details.map(firstLine), age: describeAge(startedAt, now) }
}

/** Finds the states of a story, the most urgent first. A story that needs nothing has one, too. */
export function findStates(modes: readonly StoryResult[]): StoryState[] {
  const open = new Set(modes.flatMap(listOpenStates))

  if (open.size > 0) {
    return STATE_ORDER.filter((state) => open.has(state))
  }

  if (modes.some((result) => PARTS.some((part) => needsReview(result, part)))) {
    return ["approved"]
  }

  if (modes.some(isSetAside)) {
    return ["flaky"]
  }

  return [modes.some(hasKnownFailure) ? "failingOnMain" : "unchanged"]
}

function isOpen(result: StoryResult): boolean {
  return listReasons(result).length > 0
}

function listOpenStates(result: StoryResult): StoryState[] {
  return listReasons(result).map((reason) => (isRejected(result, reason) ? "rejected" : reason))
}

/** Whether someone rejected the part that a reason is about. Nobody decides on a failure, so that is never rejected. */
export function isRejected({ decisions }: StoryResult, reason: ReviewReason): boolean {
  return decisions[reason === "accessibility" ? "violations" : "image"] === "rejected"
}

function viewStory(modes: readonly StoryResult[], states: readonly StoryState[]): StoryInRun {
  const open = sortBy(modes.filter(isOpen), [(result) => -(findShare(result) ?? 0)])
  const shown = open[0]!

  return {
    story: {
      id: firstLine(shown.storyId),
      states,
      problem: describeProblem(open, modes.length),
      modes: open.map(({ mode }) => firstLine(mode)),
      share: findShare(shown)
    },
    shown
  }
}

function findShare(result: StoryResult): number | null {
  return listReasons(result).includes("changed") ? measureDifference(findComparison(result)).share : null
}

/** Says why a story failed, or which accessibility issues it has. */
function describeProblem(open: readonly StoryResult[], modeCount: number): string | null {
  const failures = open.flatMap(({ mode, outcome }) =>
    outcome.status === "failed" ? [{ mode: firstLine(mode), message: firstLine(outcome.message) }] : []
  )

  if (failures.length > 0) {
    return [...Map.groupBy(failures, ({ message }) => message)]
      .map(([message, found]) =>
        found.length === modeCount ? message : `${message} (${found.map(({ mode }) => mode).join(", ")})`
      )
      .join(" ")
  }

  const issues = uniqBy(open.flatMap(listBlockingIssues), ({ rule }) => rule)
  const critical = issues.filter(({ impact }) => impact === "critical").length

  if (issues.length > 0) {
    const kind = open.some(hasNewViolations) ? "new issue" : "issue"

    return `${plural(issues.length, kind)}${critical > 0 ? `, ${critical} critical` : ""}`
  }

  const [message] = open.flatMap(({ outcome }) =>
    outcome.status === "captured" && outcome.accessibility.status === "failed" ? [outcome.accessibility.message] : []
  )

  return message === undefined ? null : `The check didn't finish: ${firstLine(message)}`
}

/** Messages from tests often have colors of their own, and a run from a fork could use such codes to mislead. */
export function cleanText(text: string): string {
  return stripVTControlCharacters(text).trim()
}

export function firstLine(text: string): string {
  return cleanText(text)
    .split("\n")[0]!
    .replaceAll(/\p{Cc}/gu, "")
}

export function describeAge(time: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - Date.parse(time)) / MINUTE_MS)
  const hours = Math.floor(minutes / MINUTES_IN_HOUR)

  if (minutes < 1) {
    return "just now"
  }

  if (hours < 1) {
    return `${plural(minutes, "minute")} ago`
  }

  return hours < HOURS_IN_DAY
    ? `${plural(hours, "hour")} ago`
    : `${plural(Math.floor(hours / HOURS_IN_DAY), "day")} ago`
}
