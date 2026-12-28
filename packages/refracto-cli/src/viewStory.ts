import type { BlobStore } from "@better-apps/refracto/contracts/blobStore"
import type { FailureReason, RunRecord, StoryResult } from "@better-apps/refracto/contracts/runRecord"
import { readBlob } from "@better-apps/refracto/engine/blobs"
import {
  hasFailedAccessibility,
  hasNewFailure,
  hasNewViolations,
  isSetAside,
  listReasons,
  needsReview,
  passes,
  type ReviewPart
} from "@better-apps/refracto/engine/gate"
import { findComparison } from "@better-apps/refracto/review/local/describeChanges"
import { findLooks } from "@better-apps/refracto/review/local/findPictures"
import { runAddress, storyAddress } from "@better-apps/refracto/reviewAddress"
import { sortBy, uniq } from "es-toolkit"
import type { PicturePlaces } from "./exportPicture.ts"
import { listBlockingIssues } from "./issues.ts"
import { measureDifference } from "./measureDifference.ts"
import type { OtherRun } from "./otherRun.ts"
import { readPictures } from "./readPictures.ts"
import type { ModeOfStory, StoryProblem, StoryView } from "./screens/drawStory.ts"
import { hasStoryPage } from "./storyPage.ts"
import { viewIssues } from "./viewIssues.ts"
import { describePicture } from "./viewReviewStep.ts"
import { cleanText, describeAge, findStates, firstLine } from "./viewRun.ts"

/** Where a PNG file says how wide and how high it is. */
const PNG_SIZE = { width: 16, height: 20 }

const FAILURES: Readonly<Record<FailureReason, string>> = {
  missing: "Storybook couldn't load this story",
  render: "The story didn't render",
  play: "Test failed",
  timeout: "The story took too long",
  browser: "The browser stopped"
}

/** Whose picture people see first. */
const MOST_URGENT: readonly ((result: StoryResult) => boolean)[] = [
  hasNewFailure,
  (result) => isUndecided(result, "image"),
  (result) => listReasons(result).length > 0,
  (result) => needsReview(result, "image"),
  isSetAside
]

/** Finds out everything about a story, or about one of its modes when the name has one. */
export async function viewStory(
  run: RunRecord,
  name: string,
  { places, now, other = null }: { places: PicturePlaces; now: Date; other?: OtherRun | null }
): Promise<Omit<StoryView, "area">> {
  const named = run.results.filter(({ key, storyId }) => key === name || storyId === name)
  const shown = findShown(named)
  const modes = run.results.filter(({ storyId }) => storyId === shown.storyId)
  const { areas } = measureDifference(findComparison(shown))
  const withOpenIssues = named.filter((result) => listReasons(result).includes("accessibility"))
  const hasPage = hasStoryPage(run, shown.storyId)
  const isHere = other === null
  const canDecide = isHere || other.decideOptions !== null
  const { isBeforeMissing, ...pictures } = await readPictures(shown, places)

  return {
    ...pictures,
    name: firstLine(name),
    id: firstLine(shown.storyId),
    file: shown.file && firstLine(shown.file),
    age: describeAge(run.startedAt, now),
    states: findStates(named),
    modes: await Promise.all(
      modes.map((result) => viewMode(run, result, { blobs: places.blobs, isShown: result === shown }))
    ),
    areas: sortBy(areas ?? [], [([, , width, height]) => -width * height]),
    note: isBeforeMissing ? `The approved picture isn't ${findPlace(other)}.` : findNote(shown),
    problems: listProblems(named),
    hasPassedTest: named.some(({ hasTest, outcome }) => hasTest && outcome.status === "captured"),
    issues: viewIssues(shown, withOpenIssues, listBlockingIssues).map(({ issue }) => issue),
    hasNewIssues: withOpenIssues.some(hasNewViolations),
    ignoredIssues: countIgnoredIssues(named),
    wasChecked: named.some(
      ({ outcome }) => outcome.status === "captured" && outcome.accessibility.status === "checked"
    ),
    toDecide: {
      image: canDecide && named.some((result) => isUndecided(result, "image")),
      violations: canDecide && named.some((result) => isUndecided(result, "violations"))
    },
    needsFix: isHere && named.some((result) => !passes(result) && needsFix(result)),
    canOpen: isHere && hasPage,
    options: other?.options ?? "",
    decideOptions: other?.decideOptions ?? "",
    address:
      other?.dashboard && hasPage
        ? storyAddress(runAddress(other.dashboard.projectAddress, run.id), shown.storyId)
        : null
  }
}

function findPlace(other: OtherRun | null): string {
  if (!other) {
    return "on this computer"
  }

  return other.dashboard ? "in the dashboard" : "on GitHub"
}

function findShown(results: readonly StoryResult[]): StoryResult {
  const findUrgency = (result: StoryResult) => {
    const index = MOST_URGENT.findIndex((applies) => applies(result))

    return index === -1 ? MOST_URGENT.length : index
  }

  return sortBy(results, [findUrgency, (result) => -(measureDifference(findComparison(result)).share ?? 0)])[0]!
}

/** Nobody needs help with a decision after it. */
function findNote(result: StoryResult): string | null {
  return isUndecided(result, "image") ? describePicture(result) : null
}

function isUndecided(result: StoryResult, part: ReviewPart): boolean {
  return needsReview(result, part) && result.decisions[part] === null
}

/** Whether only another version of the code can make a result pass. */
function needsFix(result: StoryResult): boolean {
  return hasNewFailure(result) || hasFailedAccessibility(result) || Object.values(result.decisions).includes("rejected")
}

async function viewMode(
  run: RunRecord,
  result: StoryResult,
  { blobs, isShown }: { blobs: BlobStore; isShown: boolean }
): Promise<ModeOfStory> {
  const { areas, share, sizeChanged } = measureDifference(findComparison(result))
  const { after, before } = findLooks(result)
  const image = (after ?? before)?.image
  const isDifferent = share !== null && share > 0

  return {
    mode: firstLine(result.mode),
    isShown,
    states: findStates([result]),
    share: isDifferent ? share : null,
    areas: areas ?? [],
    sizeChanged: sizeChanged ?? false,
    size: isDifferent && image !== undefined ? (run.pictureSizes?.[image] ?? (await readSize(blobs, image))) : null
  }
}

/** Reads the size without the whole picture. */
async function readSize(blobs: BlobStore, image: string): Promise<ModeOfStory["size"]> {
  const bytes = await readBlob(blobs, image)

  if (!bytes || bytes.length < PNG_SIZE.height + 4) {
    return null
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset)

  return [view.getUint32(PNG_SIZE.width), view.getUint32(PNG_SIZE.height)]
}

/** Lists why the story failed, once for all modes where the reason is the same. */
function listProblems(results: readonly StoryResult[]): StoryProblem[] {
  const found = results.flatMap((result) => {
    const problem = findProblem(result)

    return problem ? [{ mode: firstLine(result.mode), problem }] : []
  })

  return [...Map.groupBy(found, ({ problem }) => JSON.stringify(problem)).values()].map((same) => ({
    ...same[0]!.problem,
    modes: same.length === results.length ? [] : same.map(({ mode }) => mode)
  }))
}

function findProblem({ file, outcome }: StoryResult): Omit<StoryProblem, "modes"> | null {
  if (outcome.status === "captured" && outcome.accessibility.status === "failed") {
    return {
      title: "The accessibility check didn't finish",
      message: findFirstPart(outcome.accessibility.message),
      place: null,
      facts: []
    }
  }

  if (outcome.status !== "failed") {
    return null
  }

  const { failure, steps = [] } = outcome.test ?? {}
  const message = findFirstPart(outcome.message)
  const step = steps.findLast(({ status }) => status === "failed")
  const isSaid = (value: string) => message.some((line) => line.includes(value))

  const facts = [
    { label: "Step", value: step?.name ?? null },
    { label: "Expected", value: failure?.expected ?? null },
    { label: "Received", value: failure?.received ?? null }
  ].flatMap(({ label, value }) => (value === null ? [] : [{ label, value: firstLine(value) }]))

  return {
    title: FAILURES[outcome.reason],
    message,
    place: file && failure?.line ? `${firstLine(file)}:${failure.line}` : null,
    // Many messages already have the values.
    facts: facts.filter(({ value }) => value !== "" && !isSaid(value))
  }
}

/** The lines before the first empty one say what is wrong. Behind them are parts of the page and of the code. */
function findFirstPart(message: string): string[] {
  const lines = cleanText(message).split("\n")
  const end = lines.findIndex((line) => line.trim() === "")

  return (end === -1 ? lines : lines.slice(0, end)).map((line) => line.replaceAll(/\p{Cc}/gu, " ").trimEnd())
}

/** Counts the rules that the story breaks, and that nobody has to look at anymore. */
function countIgnoredIssues(results: readonly StoryResult[]): number {
  return uniq(
    results.flatMap((result) =>
      result.outcome.status === "captured" &&
      result.outcome.accessibility.status === "checked" &&
      !listReasons(result).includes("accessibility")
        ? result.outcome.accessibility.violations.map(({ rule }) => rule)
        : []
    )
  ).length
}
