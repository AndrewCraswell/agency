import { once } from "node:events"
import { CommandError } from "@better-apps/refracto/commandError"
import type { BlobStore } from "@better-apps/refracto/contracts/blobStore"
import type { StoryToReview } from "@better-apps/refracto/contracts/reporter"
import type { ReviewReason } from "@better-apps/refracto/contracts/reporter"
import type { Box, RunRecord, StoryResult, Violation } from "@better-apps/refracto/contracts/runRecord"
import type { SlicedRun } from "@better-apps/refracto/contracts/slicedRun"
import { orderByUrgency, allPass } from "@better-apps/refracto/engine/gate"
import { hasNewFailure, isUnstable, listReasons, summarizeRun } from "@better-apps/refracto/engine/gate"
import {
  findComparison,
  findVerdict,
  isChange,
  listChangedStories
} from "@better-apps/refracto/review/local/describeChanges"
import { findLooks } from "@better-apps/refracto/review/local/findPictures"
import { runAddress, storyAddress } from "@better-apps/refracto/reviewAddress"
import { readSlices, headOf, sliceRun } from "@better-apps/refracto/slicedRun"
import { createSpool, type FileRange } from "@better-apps/refracto/spool"
import { limitAsync } from "es-toolkit"
import { exportPicture, pictureFolder, type PicturePlaces } from "./exportPicture.ts"
import { listBlockingIssues } from "./issues.ts"
import { measureDifference, type MeasuredDifference } from "./measureDifference.ts"
import { loadProjectConfig } from "./openProject.ts"
import { describeDashboardRun, type OtherRun, type RunInDashboard } from "./otherRun.ts"
import { findTextStream, print } from "./output.ts"
import { listSteps } from "./review.ts"
import { describeWaiting } from "./reviewers/describeReviewers.ts"
import { STATE_ORDER, type StoryState } from "./screens/drawResult.ts"
import { drawStatus, type StatusView } from "./screens/drawStatus.ts"
import type { NextCommand } from "./screens/page.ts"
import { readTerminal } from "./terminal/readTerminal.ts"
import type { StoryInRun } from "./viewRun.ts"
import { addPictures, describeOrigin, cleanText, isRejected, orderStories, viewRun } from "./viewRun.ts"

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
  const run = await config.records.openRun()

  if (!run) {
    throw new CommandError("There is no run on this computer yet.", { code: "noRun", next: "refracto run" })
  }

  const passed = json ? await printRunForScripts(run, config.blobs) : await printLocalStatus(run, config.blobs, all)

  return passed ? 0 : 1
}

/** Says how a run from somewhere else stands. Returns the exit code. */
export async function reportOtherRun(
  { run, places, options, decideOptions, newestOptions, dashboard }: OtherRun,
  { json = false, all = false }: StatusFlags
): Promise<number> {
  const standing = findStanding(run)

  if (json) {
    await printForScripts(sliceRun(run), places, dashboard)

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
export function printRunForScripts(run: SlicedRun, blobs: BlobStore) {
  return printForScripts(run, { blobs, folder: pictureFolder(headOf(run).id) })
}

type StoryOutput = FileRange & Pick<StoryToReview, "reasons" | "difference">

/** Wait for slow pipes. Otherwise the stream itself can queue the whole report. */
async function writeTo(stream: NodeJS.WriteStream, text: string) {
  if (!stream.write(text)) {
    await once(stream, "drain")
  }
}

/** Export pictures before starting stdout. Only sort keys and file offsets outlive a slice. */
async function printForScripts(slices: SlicedRun, places: PicturePlaces, dashboard: RunInDashboard | null = null) {
  const run = headOf(slices)
  const { branch, commit, startedAt, unreachableHosts, onlyStories = null } = run
  const spool = createSpool()
  const open: StoryOutput[] = []
  const other: FileRange[] = []
  let left = 0
  let passed = true

  try {
    for await (const [slice] of readSlices(slices)) {
      const summary = summarizeRun(slice)
      const standing = findStanding(slice, summary)
      passed &&= standing.passed
      left += standing.left
      const described = await describeStories(slice, standing, places, dashboard?.projectAddress)

      const priorities = new Map(
        summary.toReview.map(({ storyId, reasons, difference }) => [storyId, { reasons, difference }])
      )

      for (const story of described) {
        const range = spool.append(JSON.stringify(story, null, 2).replaceAll("\n", "\n    "))
        const priority = priorities.get(story.id)

        if (priority) {
          open.push({ ...range, ...priority })
        } else {
          other.push(range)
        }
      }
    }

    const header = {
      ...describeDashboardRun(run, dashboard),
      branch,
      commit,
      startedAt,
      onlyStories,
      passed: onlyStories ? null : passed,
      left,
      unreachableHosts
    }

    let chunk = JSON.stringify(header, null, 2).slice(0, -2) + ',\n  "stories": ['
    let first = true

    for (const group of [orderByUrgency(open), other]) {
      for (const entry of group) {
        chunk += (first ? "\n    " : ",\n    ") + spool.read(entry)
        first = false

        if (chunk.length >= 65536) {
          await writeTo(process.stdout, chunk)
          chunk = ""
        }
      }
    }

    await writeTo(process.stdout, chunk + (first ? "" : "\n  ") + "]\n}\n")

    return passed
  } finally {
    spool.close()
  }
}

export function findStanding(run: RunRecord, { passed, toReview } = summarizeRun(run)): Standing {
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

/** Group and count modes together, then order the open stories across slices. */
async function printLocalStatus(slices: SlicedRun, blobs: BlobStore, showAll: boolean) {
  const run = headOf(slices)
  const stream = findTextStream()
  const terminal = await readTerminal(stream)
  const counts: Partial<Record<StoryState, number>> = {}
  const spool = createSpool()
  const index: (FileRange & { rank: number; share: number })[] = []
  let passed = true
  let canReview = false
  let left = 0
  let widest = 0
  let total = 0
  const pageSize = showAll ? STORIES_AT_ONCE : Math.max(terminal.rows, 3)
  let firstPage: StoryInRun[] = []

  try {
    for await (const [slice] of readSlices(slices)) {
      const view = viewRun(slice)
      passed &&= allPass(slice)
      left += findStanding(slice).left
      canReview ||= listSteps(slice).length > 0

      for (const state of STATE_ORDER) {
        const amount = view.counts[state]

        if (amount) {
          counts[state] = (counts[state] ?? 0) + amount
        }
      }

      total += view.open.length

      // A story below the first screen in its own slice can't make the first screen of the whole run.
      if (!showAll) {
        firstPage = orderStories([...firstPage, ...view.open.slice(0, pageSize)]).slice(0, pageSize)
        continue
      }

      for (const item of view.open) {
        const { story } = item
        widest = Math.max(widest, story.id.length)
        index.push({
          ...spool.append(JSON.stringify(item)),
          rank: STATE_ORDER.indexOf(story.states[0]!),
          share: story.share ?? 0
        })
      }
    }

    index.sort((a, b) => a.rank - b.rank || b.share - a.share)
    const next = findNextCommands(run, passed, left, canReview)
    const origin = describeOrigin(run, new Date())
    const pictureCount = showAll ? pageSize : Math.ceil(terminal.rows / PICTURE_ROWS)

    for (let from = 0; from < Math.max(1, index.length); from += pageSize) {
      const open = showAll
        ? index.slice(from, from + pageSize).map((range): StoryInRun => JSON.parse(spool.read(range)))
        : firstPage

      const stories = await addPictures(open, blobs, terminal.pictures === null ? 0 : pictureCount)
      const part = { first: from === 0, last: from + pageSize >= index.length, total, widest }

      const text = drawStatus(
        {
          origin,
          counts,
          stories,
          showAll,
          notes: run.onlyStories ? ["This run is only about the stories you named."] : [],
          next,
          listCommand: "refracto status --all",
          part
        },
        terminal
      )

      await writeTo(stream, text + "\n")
    }

    return passed
  } finally {
    spool.close()
  }
}

function findNextCommands(run: RunRecord, passed: boolean, left: number, canReview: boolean): NextCommand[] {
  if (passed) {
    return run.onlyStories ? [{ command: "refracto run", reason: "Check every story" }] : []
  }

  // Nobody can accept a failure, so `refracto review` has no question about it.
  return left > 0 && canReview
    ? [{ command: "refracto review", reason: "Go through them" }]
    : [{ command: "refracto run", reason: "Check again after a fix" }]
}
