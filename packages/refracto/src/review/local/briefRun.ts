import { omit, pick } from "es-toolkit"
import type { RunRecord } from "../../contracts/runRecord.ts"
import { withoutHeldApprovals } from "../../engine/decisions.ts"
import { isFirstRun } from "../../engine/firstRun.ts"
import type { RunBrief, RunView } from "../briefStore.ts"
import { describeStopped } from "./describeAccessibility.ts"
import { describeNote, describeView } from "./describeRun.ts"
import { countOpenIssues } from "./findOpenViolations.ts"
import { listApprovals } from "./listPastApprovers.ts"
import type { FindPicture } from "./pictures.ts"
import { isOver, viewRunAs } from "./showOwnDecisions.ts"

/** Works out once what every list needs of a run, whoever is looking. */
export async function briefRun(run: RunRecord, findPicture: FindPicture): Promise<RunBrief> {
  const { answers } = run
  const approvedState = toApprovedState(run)

  const [view, ownViews, stopped] = await Promise.all([
    describeView(run, findPicture),
    describeOwnViews(run, findPicture),
    describeStopped(approvedState, findPicture)
  ])

  return {
    ...pick(run, [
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
    approvals: listApprovals(run),
    note: describeNote(run),
    openIssueCount: countOpenIssues(approvedState),
    stopped,
    ...(isFirstRun(run) && { firstPictures: describeFirstPictures(approvedState) }),
    view,
    ...(ownViews && { ownViews })
  }
}

/** The run without the approvals that still wait for someone else, because those don't count yet. */
export const toApprovedState = (run: RunRecord): RunRecord => ({
  ...run,
  results: run.results.map(withoutHeldApprovals)
})

function describeFirstPictures({ earlyApprovals, results, review }: RunRecord): RunBrief["firstPictures"] {
  const approval = earlyApprovals?.[0] ?? review

  return {
    isApproved: results.some(({ decisions }) => decisions.image === "accepted"),
    approval: approval && pick(approval, ["reviewer", "submittedAt", "note"])
  }
}

async function describeOwnViews(run: RunRecord, findPicture: FindPicture): Promise<RunBrief["ownViews"]> {
  const { answers = [] } = run

  if (answers.length === 0 || isOver(run)) {
    return undefined
  }

  const viewAs = (personId: string | null) => describeView(viewRunAs(run, personId), findPicture)
  const started = answers.filter(({ verdict }) => verdict === null)

  const [others, views] = await Promise.all([
    viewAs(null),
    Promise.all(started.map(async ({ personId }) => [personId, await viewAs(personId)] as const))
  ])

  return { others, byPerson: Object.fromEntries(views) }
}

/** The run as this person has to review it, as `showOwnDecisions` shows it. */
export function pickView({ answers = [], ownViews, view }: RunBrief, myId: string | undefined): RunView {
  const mine = answers.find(({ personId }) => personId === myId)

  if (!ownViews || myId === undefined || (mine && mine.verdict !== null)) {
    return view
  }

  return ownViews.byPerson[myId] ?? ownViews.others
}
