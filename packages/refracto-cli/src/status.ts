import { stripVTControlCharacters } from "node:util"
import type { ReviewReason } from "@better-apps/refracto/contracts/reporter"
import type { Box, RunRecord, StoryResult, Violation } from "@better-apps/refracto/contracts/runRecord"
import { isUnstable, listReasons, needsReview, summarizeRun } from "@better-apps/refracto/engine/gate"
import { plural } from "@better-apps/refracto/plural"
import {
  findComparison,
  findVerdict,
  isChange,
  listChangedStories
} from "@better-apps/refracto/review/local/describeChanges"
import { findLooks } from "@better-apps/refracto/review/local/findPictures"
import { runAddress, storyAddress } from "@better-apps/refracto/reviewAddress"
import { limitAsync } from "es-toolkit"
import { colors } from "./colors.ts"
import { loadLatestRun } from "./decide.ts"
import { exportPicture, pictureFolder, type PicturePlaces } from "./exportPicture.ts"
import { listBlockingIssues } from "./issues.ts"
import { measureDifference, type MeasuredDifference } from "./measureDifference.ts"
import { loadProjectConfig, type ResolvedConfig } from "./openProject.ts"
import { describeAccessibility, describeNamedRun, print, printJson, shortenList } from "./output.ts"
import { listSteps } from "./review.ts"

const STORIES_AT_ONCE = 16

const MINUTE_MS = 60_000
const MINUTES_IN_HOUR = 60
const HOURS_IN_DAY = 24

export interface StatusFlags {
  json?: boolean
}

/** What `--json` prints for a story in one mode. The README explains every field. */
interface StoryStatus extends MeasuredDifference {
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
  rejected: number
}

/** Says how the latest run stands, for people or for scripts. Returns the exit code. */
export async function status({ json = false }: StatusFlags): Promise<number> {
  const config = await loadProjectConfig()
  const run = await loadLatestRun(config)
  const standing = findStanding(run)

  if (json) {
    await printRunForScripts(run, config)
  } else {
    print(describeStatus(run, standing, describeNextStep(run, standing)))
  }

  return standing.passed ? 0 : 1
}

/**
 * Says how a run from somewhere else stands, and copies its pictures into the folder. Nobody can decide on such a run here,
 * so this never suggests it. Returns the exit code.
 */
export async function reportFetchedRun(
  run: RunRecord,
  places: PicturePlaces,
  { json = false }: StatusFlags
): Promise<number> {
  const standing = findStanding(run)

  if (json) {
    await printForScripts(run, standing, places)
  } else {
    const stories = await describeStories(run, standing, places)
    const hasPictures = stories.some(({ before, after }) => before !== null || after !== null)
    print(describeStatus(run, standing, hasPictures ? `The pictures are in ${colors.bold(places.folder)}.` : ""))
  }

  return standing.passed ? 0 : 1
}

/** Prints a run of this computer for scripts, the same way after `refracto run` and for `refracto status`. */
export async function printRunForScripts(run: RunRecord, { blobs }: Pick<ResolvedConfig, "blobs">): Promise<void> {
  await printForScripts(run, findStanding(run), { blobs, folder: pictureFolder(run.id) })
}

async function printForScripts(run: RunRecord, standing: Standing, places: PicturePlaces): Promise<void> {
  const { left } = standing
  const { branch, commit, startedAt, unreachableHosts, onlyStories = null } = run
  // A script that only reads `passed` must not take a few stories for the whole project.
  const passed = onlyStories ? null : standing.passed
  const stories = await describeStories(run, standing, places)
  const report = { branch, commit, startedAt, onlyStories, passed, left, unreachableHosts, stories }
  printJson(report)
}

function findStanding(run: RunRecord): Standing {
  const { passed, toReview } = summarizeRun(run)
  const stories = Map.groupBy(run.results, ({ storyId }) => storyId)

  const verdicts = listChangedStories(run).map((results) =>
    results.filter(isChange).map((result) => findVerdict(run, result))
  )

  const rejected = verdicts.filter((modes) => modes.includes("rejected")).length

  return {
    passed,
    stories: [...stories.values()],
    open: toReview.map(({ storyId }) => stories.get(storyId) ?? []),
    left: verdicts.filter((modes) => modes.includes(null) && !modes.includes("rejected")).length,
    rejected
  }
}

/**
 * Lists what keeps the run from passing, with one entry for each mode, and copies the pictures to where it says. A run of
 * named stories also lists the ones that pass, because someone wants to know about each of them.
 */
async function describeStories(
  run: RunRecord,
  { open, stories }: Standing,
  places: PicturePlaces
): Promise<StoryStatus[]> {
  const listed = run.onlyStories ? [...new Set([...open, ...stories])] : open
  // Only the workflow that saves runs for the dashboard has this address.
  const dashboardUrl = process.env.REFRACTO_ADDRESS

  const describe = limitAsync(async (result: StoryResult): Promise<StoryStatus | null> => {
    const status = listReasons(result)

    if (status.length === 0 && !run.onlyStories) {
      return null
    }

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
  }, STORIES_AT_ONCE)

  const described = await Promise.all(listed.flat().map(describe))

  return described.filter((story) => story !== null)
}

/** Whether someone rejected the part that a reason is about. Nobody decides on a failure, so that is never rejected. */
function isRejected({ decisions }: StoryResult, reason: ReviewReason): boolean {
  return decisions[reason === "accessibility" ? "violations" : "image"] === "rejected"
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

function describeStatus(run: RunRecord, standing: Standing, nextStep: string): string {
  const { stories, open } = standing

  const count = (heading: string, matches: (result: StoryResult) => boolean) => {
    const { length } = stories.filter((results) => results.some(matches))

    return length === 0 ? [] : [`${heading}  ${colors.dim(plural(length, "story", "stories"))}`]
  }

  const sections = [
    ...listProblems(colors.red("Failed"), open, "failed", ({ outcome }) =>
      outcome.status === "failed" ? outcome.message : null
    ),
    ...listProblems(colors.red("Accessibility"), open, "accessibility", describeAccessibility),
    ...count(colors.yellow("Changed"), (result) => hasPictureToReview(result, "changed")),
    ...count(colors.cyan("New"), (result) => hasPictureToReview(result, "new")),
    ...count(colors.yellow("Removed"), ({ outcome }) => outcome.status === "removed")
  ].join("\n")

  return [
    `\n${colors.bold(run.branch)}  ${colors.dim(describeAge(run.startedAt, new Date()))}`,
    sections,
    `${plural(stories.length, "story", "stories")}: ${describeOutcome(standing)}`,
    nextStep,
    describeNamedRun(run)
  ]
    .filter(Boolean)
    .join("\n\n")
}

function hasPictureToReview(result: StoryResult, status: "changed" | "new"): boolean {
  const { outcome } = result

  return needsReview(result, "image") && outcome.status === "captured" && outcome.visual.status === status
}

/** Lists the stories that don't pass for this reason, each with what is wrong. */
function listProblems(
  heading: string,
  stories: Standing["open"],
  reason: ReviewReason,
  describe: (result: StoryResult) => string | null
): string[] {
  const items = stories.flatMap((results) => {
    const problems = describeInModes(results, (result) =>
      listReasons(result).includes(reason) ? describe(result) : null
    )

    return problems.length === 0
      ? []
      : [[nameStory(results[0]!), ...problems.map((problem) => `    ${colors.dim(problem)}`)].join("\n")]
  })

  return items.length === 0 ? [] : [heading, ...shortenList(items).map((item) => `  ${item}`)]
}

/** Takes the first line of each problem. Modes with the same one share it, and are named unless it is all of them. */
function describeInModes(results: readonly StoryResult[], describe: (result: StoryResult) => string | null): string[] {
  const problems = results.flatMap((result) => {
    const problem = describe(result)

    return problem === null ? [] : [{ line: firstLine(problem), mode: result.mode }]
  })

  return [...Map.groupBy(problems, ({ line }) => line)].map(([line, found]) =>
    found.length === results.length ? line : `${line} (${found.map(({ mode }) => mode).join(", ")})`
  )
}

function nameStory({ title, name }: StoryResult): string {
  return cleanText(name ? `${title}/${name}` : title)
}

function firstLine(text: string): string {
  return cleanText(text).split("\n")[0]!.trim()
}

/** Error messages from tests often have colors of their own, and a run from a fork could use such codes to mislead. */
function cleanText(text: string): string {
  return stripVTControlCharacters(text).trim()
}

function describeOutcome({ left, rejected }: Standing): string {
  const counts = [
    [left, "left to review"],
    [rejected, "rejected"]
  ] as const

  const open = counts.filter(([count]) => count > 0)

  return open.length === 0
    ? colors.green("nothing left to review.")
    : colors.bold(`${open.map(([count, label]) => `${count.toLocaleString("en-US")} ${label}`).join(", ")}.`)
}

function describeNextStep(run: RunRecord, { passed, left, rejected }: Standing): string {
  const them = (count: number) => (count === 1 ? "it" : "them")

  if (passed) {
    return ""
  }

  // Nobody can accept a failure, so `refracto review` has no question about it.
  return left > 0 && listSteps(run).length > 0
    ? `Run ${colors.bold("refracto review")} to go through ${them(left)}.`
    : `Fix ${them(left + rejected)}, then run Refracto again.`
}

function describeAge(time: string, now: Date): string {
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
