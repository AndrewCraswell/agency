import { omit, pick } from "es-toolkit"
import type { RunRecord } from "../../contracts/runRecord.ts"
import type { SlicedRun } from "../../contracts/slicedRun.ts"
import { withoutHeldApprovals } from "../../engine/decisions.ts"
import { gatherFirstRun } from "../../engine/firstRun.ts"
import { isDecided } from "../../engine/ownDecisions.ts"
import { isSettled } from "../../settledStories.ts"
import { changeSlices, gatherChanges, headOf, perSlice, seeing, type Gatherer } from "../../slicedRun.ts"
import type { RunBrief, RunView } from "../briefStore.ts"
import { describeStopped, gatherStopped } from "./describeAccessibility.ts"
import { listStories, showRun } from "./describeChanges.ts"
import { describeView, gatherNote, gatherView, type FoundView } from "./describeRun.ts"
import { countOpenIssues } from "./findOpenViolations.ts"
import { gatherApprovals } from "./listPastApprovers.ts"
import type { FindPicture } from "./pictures.ts"
import { viewRunAs } from "./showOwnDecisions.ts"

/** Works out once what every list needs of a run, whoever is looking. It reads the results only once. */
export async function briefRun(run: SlicedRun, findPicture: FindPicture): Promise<RunBrief> {
  const head = headOf(run)
  const { answers } = head
  const shown = showRun(run)

  const approved = perSlice(takeOutHeld)
  const everyone = gatherView()
  const own = gatherOwnViews(head)
  const stopped = seeing(approved, gatherStopped())
  const issueCount = seeing(approved, gatherIssueCount(run.saved.countSettledIssues()))
  const isApproved = seeing(approved, gatherIsApproved())
  const approvals = gatherApprovals(head)
  const note = gatherNote(head)
  const first = gatherFirstRun()
  await gatherChanges(run, [everyone, own, stopped, issueCount, isApproved, approvals, note, first])
  const ownViews = own.finish()
  const describe = (view: FoundView) => describeView(view, shown, findPicture)

  return {
    ...pick(head, [
      "author",
      "branch",
      "captureMs",
      "commit",
      "decisionCommits",
      "environment",
      "id",
      "isClosed",
      "pullRequest",
      "review",
      "startedAt",
      "title"
    ]),
    ...(answers && { answers: answers.map((answer) => omit(answer, ["decisions"])) }),
    approvals: approvals.finish(),
    note: note.finish(),
    openIssueCount: issueCount.finish(),
    stopped: await describeStopped(stopped.finish(), shown, findPicture),
    ...(first.finish() && { firstPictures: describeFirstPictures(head, isApproved.finish()) }),
    view: await describe(everyone.finish()),
    ...(ownViews && {
      ownViews: {
        others: await describe(ownViews.others),
        byPerson: Object.fromEntries(
          await Promise.all(
            ownViews.byPerson.map(async ([personId, view]) => [personId, await describe(view)] as const)
          )
        )
      }
    })
  }
}

const takeOutHeld = (slice: RunRecord): RunRecord => ({ ...slice, results: slice.results.map(withoutHeldApprovals) })

/** The run without the approvals that still wait for someone else, because those don't count yet. */
export const toApprovedState = (run: SlicedRun): SlicedRun => changeSlices(run, takeOutHeld)

/** The settled stories are counted already. */
function gatherIssueCount(settled: number): Gatherer<number> {
  let count = settled

  return {
    add(slice) {
      const changed = listStories(slice).filter((story) => !isSettled(story))
      count += countOpenIssues(slice, changed.flat())
    },
    finish: () => count
  }
}

function gatherIsApproved(): Gatherer<boolean> {
  let isApproved = false

  return {
    add({ results }) {
      isApproved ||= results.some(({ decisions }) => decisions.image === "accepted")
    },
    finish: () => isApproved
  }
}

function describeFirstPictures({ earlyApprovals, review }: RunRecord, isApproved: boolean): RunBrief["firstPictures"] {
  const approval = earlyApprovals?.[0] ?? review

  return { isApproved, approval: approval && pick(approval, ["reviewer", "submittedAt", "note"]) }
}

interface FoundOwnViews {
  others: FoundView
  byPerson: readonly (readonly [personId: string, view: FoundView])[]
}

/** Null once the run is over, and where only one person decides. */
function gatherOwnViews({ answers = [], review }: RunRecord): Gatherer<FoundOwnViews | null> {
  if (answers.length === 0) {
    return { add: () => undefined, finish: () => null }
  }

  const viewAs = (personId: string | null) => seeing((slice) => viewRunAs(slice, personId), gatherView())
  const others = viewAs(null)

  const started = answers
    .filter(({ verdict }) => verdict === null)
    .map(({ personId }) => ({ personId, view: viewAs(personId) }))

  let isOver = review !== null

  return {
    add(slice) {
      isOver &&= isDecided(slice)
      others.add(slice)
      started.forEach(({ view }) => view.add(slice))
    },
    finish: () =>
      isOver
        ? null
        : { others: others.finish(), byPerson: started.map(({ personId, view }) => [personId, view.finish()] as const) }
  }
}

/** The run as this person has to review it, as `showOwnDecisions` shows it. */
export function pickView({ answers = [], ownViews, view }: RunBrief, myId: string | undefined): RunView {
  const mine = answers.find(({ personId }) => personId === myId)

  if (!ownViews || myId === undefined || (mine && mine.verdict !== null)) {
    return view
  }

  return ownViews.byPerson[myId] ?? ownViews.others
}
