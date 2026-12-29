import type { BlobStore } from "@better-apps/refracto/contracts/blobStore"
import type { ReviewReason } from "@better-apps/refracto/contracts/reporter"
import type { Box, RunRecord, StoryResult, Violation } from "@better-apps/refracto/contracts/runRecord"
import { hasNewFailure, isUnstable, listReasons, summarizeRun } from "@better-apps/refracto/engine/gate"
import {
  findComparison,
  findVerdict,
  isChange,
  listChangedStories
} from "@better-apps/refracto/review/local/describeChanges"
import { findLooks } from "@better-apps/refracto/review/local/findPictures"
import { runAddress, storyAddress } from "@better-apps/refracto/reviewAddress"
import { limitAsync } from "es-toolkit"
import { loadLatestRun } from "./decide.ts"
import { exportPicture, pictureFolder, type PicturePlaces } from "./exportPicture.ts"
import { listBlockingIssues } from "./issues.ts"
import { measureDifference, type MeasuredDifference } from "./measureDifference.ts"
import { loadProjectConfig, type ResolvedConfig } from "./openProject.ts"
import { describeDashboardRun, type OtherRun, type RunInDashboard } from "./otherRun.ts"
import { findTextStream, print, printJson } from "./output.ts"
import { listSteps } from "./review.ts"
import { describeWaiting } from "./reviewers/describeReviewers.ts"
import { drawStatus, type StatusView } from "./screens/drawStatus.ts"
import type { NextCommand } from "./screens/page.ts"
import { readTerminal } from "./terminal/readTerminal.ts"
import { addPictures, describeOrigin, cleanText, isRejected, viewRun } from "./viewRun.ts"

const STORIES_AT_ONCE = 16

/** A story with a picture takes at least this many rows, so more pictures never fit. */
const PICTURE_ROWS = 3

export interface StatusFlags {
  json?: boolean
  /** Lists every story that needs something, however many fit into the window. */
  all?: boolean
}

/** What `--json` prints for a story in one mode. The README explains every field. */
export interface StoryStatus extends MeasuredDifference {
  id: string
  mode: string
  file: string | null
  status: readonly ReviewReason[]
  rejected: readonly ReviewReason[]
  capturesDisagreed: boolean
  markedFlaky: boolean
  error: string | null
  issues: readonly IssueStatus[]
  review: string | null
  before: string | null
  after: string | null
  difference: string | null
}

type IssueStatus = Pick<Violation, "rule" | "impact" | "help" | "helpUrl"> & {
  elements: readonly { target: string; html: string; message: string; area: Box | null }[]
}

interface Standing {
  passed: boolean
  /** The results of every story, one for each of its modes. */
  stories: readonly (readonly StoryResult[])[]
  /** The stories that keep the run from passing, the most urgent one first. */
  open: readonly (readonly StoryResult[])[]
  /** Stories that still need a decision or a fix in one of their modes, unless someone rejected another one. */
  left: number
}

/** Says how the latest run stands, for people or for scripts. Returns the exit code. */
export async function status({ json = false, all = false }: StatusFlags): Promise<number> {
  const config = await loadProjectConfig()
  const run = await loadLatestRun(config)
  const standing = findStanding(run)

  if (json) {
    await printRunForScripts(run, config)
  } else {
    const next = findNextCommands(run, standing)
    await printStatus(run, { blobs: config.blobs, showAll: all, notes: [], next, listCommand: "refracto status --all" })
  }

  return standing.passed ? 0 : 1
}

/** Says how a run from somewhere else stands. Returns the exit code. */
export async function reportOtherRun(
  { run, places, options, decideOptions, newestOptions, dashboard }: OtherRun,
  { json = false, all = false }: StatusFlags
): Promise<number> {
  const standing = findStanding(run)

  if (json) {
    await printForScripts(run, standing, places, dashboard)

    return standing.passed ? 0 : 1
  }

  const isOver = standing.passed || dashboard?.outcome === "closed"

  await printStatus(run, {
    blobs: places.blobs,
    showAll: all,
    notes: dashboard
      ? [
          ...explainEnd(dashboard.outcome),
          ...explainWait(standing, dashboard),
          `${isOver ? "See it" : "Review it"} in the dashboard: ${runAddress(dashboard.projectAddress, run.id)}`
        ]
      : await listFolder(run, standing, places),
    next: suggestNext(standing, newestOptions, decideOptions),
    listCommand: `refracto status${options} --all`
  })

  return standing.passed ? 0 : 1
}

function suggestNext(standing: Standing, newestOptions: string | null, decideOptions: string | null): NextCommand[] {
  if (newestOptions !== null) {
    return [{ command: `refracto status${newestOptions}`, reason: "See the newest one" }]
  }

  return decideOptions === null ? [] : suggestStory(standing, decideOptions)
}

/** Suggests to look at the first story that someone still has to decide on. That says how to decide, too. */
export function suggestStory({ open }: Pick<Standing, "open">, options: string): NextCommand[] {
  const first = open.find(
    (modes) =>
      modes.some((result) => listReasons(result).length > 0 && !hasNewFailure(result)) &&
      !modes.some(({ decisions }) => Object.values(decisions).includes("rejected"))
  )?.[0]

  return first ? [{ command: `refracto show ${first.storyId}${options}`, reason: "See what changed" }] : []
}

/** Copies the pictures from GitHub, which has no page to see them on, and says where they are. */
async function listFolder(run: RunRecord, standing: Standing, places: PicturePlaces): Promise<string[]> {
  const stories = await describeStories(run, standing, places)
  const hasPictures = stories.some(({ before, after }) => before !== null || after !== null)

  return hasPictures ? [`The pictures are in ${places.folder}.`] : []
}

/** Says whom a run waits for that this person has nothing left to decide on. */
function explainWait({ left }: Standing, { outcome, reviewers }: NonNullable<OtherRun["dashboard"]>): string[] {
  const waiting = left === 0 && outcome === "review" ? describeWaiting(reviewers) : null

  return waiting ? [waiting] : []
}

/** Says why nobody has to review a run anymore. */
function explainEnd(outcome: string): string[] {
  if (outcome === "replaced") {
    return ["A newer run of this branch replaced this one."]
  }

  return outcome === "closed" ? ["Its pull request was merged or closed, so nobody has to review it anymore."] : []
}

/** Prints a run of this computer for scripts, the same way after `refracto run` and for `refracto status`. */
export async function printRunForScripts(run: RunRecord, { blobs }: Pick<ResolvedConfig, "blobs">): Promise<void> {
  await printForScripts(run, findStanding(run), { blobs, folder: pictureFolder(run.id) })
}

async function printForScripts(
  run: RunRecord,
  standing: Standing,
  places: PicturePlaces,
  dashboard: RunInDashboard | null = null
): Promise<void> {
  const { left } = standing
  const { branch, commit, startedAt, unreachableHosts, onlyStories = null } = run
  // A script that only reads `passed` must not take a few stories for the whole project.
  const passed = onlyStories ? null : standing.passed
  const stories = await describeStories(run, standing, places, dashboard?.projectAddress)

  const report = {
    ...describeDashboardRun(run, dashboard),
    branch,
    commit,
    startedAt,
    onlyStories,
    passed,
    left,
    unreachableHosts,
    stories
  }

  printJson(report)
}

export function findStanding(run: RunRecord): Standing {
  const { passed, toReview } = summarizeRun(run)
  const stories = Map.groupBy(run.results, ({ storyId }) => storyId)

  const verdicts = listChangedStories(run).map((results) =>
    results.filter(isChange).map((result) => findVerdict(run, result))
  )

  return {
    passed,
    stories: [...stories.values()],
    open: toReview.map(({ storyId }) => stories.get(storyId) ?? []),
    left: verdicts.filter((modes) => modes.includes(null) && !modes.includes("rejected")).length
  }
}

/**
 * Lists what keeps the run from passing, with one entry for each mode, and copies the pictures to where it says. A run of
 * named stories also lists the ones that pass, because someone wants to know about each of them.
 */
async function describeStories(
  run: RunRecord,
  { open, stories }: Standing,
  places: PicturePlaces,
  dashboardUrl?: string
): Promise<StoryStatus[]> {
  const listed = run.onlyStories ? [...new Set([...open, ...stories])] : open

  const describe = limitAsync(
    async (result: StoryResult): Promise<StoryStatus | null> =>
      listReasons(result).length === 0 && !run.onlyStories
        ? null
        : describeForScripts(run, result, places, dashboardUrl),
    STORIES_AT_ONCE
  )

  const described = await Promise.all(listed.flat().map(describe))

  return described.filter((story) => story !== null)
}

/** Describes a story in one mode, and copies its pictures to where it says. */
export async function describeForScripts(
  run: RunRecord,
  result: StoryResult,
  places: PicturePlaces,
  // For a run that isn't from the dashboard, only the workflow that saves it there has the address.
  dashboardUrl = process.env.REFRACTO_ADDRESS
): Promise<StoryStatus> {
  const status = listReasons(result)
  const looks = findLooks(result)
  const comparison = findComparison(result)
  const diffImage = comparison?.status === "different" ? comparison.diffImage : null

  const copy = async (name: "before" | "after" | "difference", image: string | null = null) =>
    image && exportPicture(places, result, name, image)

  const [before, after, difference] = await Promise.all([
    copy("before", looks.before?.image),
    copy("after", looks.after?.image),
    copy("difference", diffImage)
  ])

  return {
    id: result.storyId,
    mode: result.mode,
    file: result.file,
    status,
    rejected: status.filter((reason) => isRejected(result, reason)),
    capturesDisagreed: isUnstable(result),
    markedFlaky: result.isFlaky ?? false,
    error: findError(result),
    issues: status.includes("accessibility") ? listBlockingIssues(result).map(describeIssue) : [],
    ...measureDifference(comparison),
    review: dashboardUrl ? storyAddress(runAddress(dashboardUrl, run.id), result.storyId) : null,
    before,
    after,
    difference
  }
}

/** Says why the story failed, or why its accessibility check didn't finish. */
function findError({ outcome }: StoryResult): string | null {
  if (outcome.status === "failed") {
    return cleanText(outcome.message)
  }

  return outcome.status === "captured" && outcome.accessibility.status === "failed"
    ? cleanText(outcome.accessibility.message)
    : null
}

function describeIssue({ rule, impact, help, helpUrl, elements }: Violation): IssueStatus {
  return {
    rule,
    impact,
    help,
    helpUrl,
    elements: elements.map(({ target, html, message, box }) => ({ target, html, message, area: box }))
  }
}

/** Draws a run for people, with its pictures if the terminal can show them. */
async function printStatus(
  run: RunRecord,
  { blobs, notes, ...options }: Pick<StatusView, "listCommand" | "next" | "notes" | "showAll"> & { blobs: BlobStore }
): Promise<void> {
  const terminal = await readTerminal(findTextStream())
  const { counts, open } = viewRun(run)
  const pictureCount = options.showAll ? open.length : Math.ceil(terminal.rows / PICTURE_ROWS)
  const stories = await addPictures(open, blobs, terminal.pictures === null ? 0 : pictureCount)
  const named = run.onlyStories ? ["This run is only about the stories you named."] : []

  const origin = describeOrigin(run, new Date())
  print(drawStatus({ ...options, origin, counts, stories, notes: [...notes, ...named] }, terminal))
}

function findNextCommands(run: RunRecord, { passed, left }: Standing): NextCommand[] {
  if (passed) {
    return run.onlyStories ? [{ command: "refracto run", reason: "Check every story" }] : []
  }

  // Nobody can accept a failure, so `refracto review` has no question about it.
  return left > 0 && listSteps(run).length > 0
    ? [{ command: "refracto review", reason: "Go through them" }]
    : [{ command: "refracto run", reason: "Check again after a fix" }]
}
