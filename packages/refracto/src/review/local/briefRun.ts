import { omit, pick } from "es-toolkit"
import type { RunRecord } from "../../contracts/runRecord.ts"
import type { SlicedRun } from "../../contracts/slicedRun.ts"
import { withoutHeldApprovals } from "../../engine/decisions.ts"
import { isOnMain } from "../../engine/mainBranch.ts"
import { isDecided } from "../../engine/ownDecisions.ts"
import { changeSlices, everySlice, headOf, readKinds, someSlice } from "../../slicedRun.ts"
import type { RunBrief, RunView } from "../briefStore.ts"
import { describeStopped } from "./describeAccessibility.ts"
import { showRun } from "./describeChanges.ts"
import { FAILED_CHECK } from "./describeIssues.ts"
import { describeNote, describeView } from "./describeRun.ts"
import { isWaiting } from "./findReplacedRuns.ts"
import { gatherApprovals } from "./listPastApprovers.ts"
import type { FindPicture } from "./pictures.ts"
import { readViews, type LineGatherer } from "./readViews.ts"
import { viewRunAs } from "./showOwnDecisions.ts"
import { knowStates } from "./storyStates.ts"

/** Works out once what every list needs of a run, whoever is looking. It only reads the results of the few stories to show. */
export async function briefRun(run: SlicedRun, findPicture: FindPicture): Promise<RunBrief> {
  const head = headOf(run)
  const { answers } = head
  const approved = toApprovedState(run)
  const issues = countIssues(approved)
  const stopped = countStopped(approved)
  const own = await listOwnViews(run)
  const approvals = gatherApprovals(head)

  for await (const [slice] of readKinds(run)) {
    approvals.add(slice)
  }

  const ownRuns = own ? [own.others, ...own.byPerson.map(([, ownRun]) => ownRun)] : []
  const found = await readViews(run.saved, [run, ...ownRuns], [issues, stopped])
  const shown = showRun(run)
  const [view, others, ...views] = await Promise.all(found.views.map((one) => describeView(one, shown, findPicture)))
  const held = stopped.finish()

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
    note: describeNote(head, found.sums),
    openIssueCount: issues.finish(),
    stopped:
      held &&
      (await describeStopped(
        { count: held.count, results: approved.change(found.findStory(held.storyId)!).results },
        shown,
        findPicture
      )),
    ...(found.sums.firstComponentCount !== null && {
      firstPictures: describeFirstPictures(
        head,
        await someSlice(run, (slice) =>
          takeOutHeld(slice).results.some(({ decisions }) => decisions.image === "accepted")
        )
      )
    }),
    view: view!,
    ...(own && {
      ownViews: {
        others: others!,
        byPerson: Object.fromEntries(own.byPerson.map(([personId], index) => [personId, views[index]!]))
      }
    })
  }
}

const takeOutHeld = (slice: RunRecord): RunRecord => ({ ...slice, results: slice.results.map(withoutHeldApprovals) })

/** The run without the approvals that still wait for someone else, because those don't count yet. */
export const toApprovedState = (run: SlicedRun): SlicedRun => changeSlices(run, takeOutHeld)

function describeFirstPictures({ earlyApprovals, review }: RunRecord, isApproved: boolean): RunBrief["firstPictures"] {
  const approval = earlyApprovals?.[0] ?? review

  return { isApproved, approval: approval && pick(approval, ["reviewer", "submittedAt", "note"]) }
}

interface OwnRuns {
  others: SlicedRun
  byPerson: readonly (readonly [personId: string, run: SlicedRun])[]
}

/** Finds whose view of a run is their own. Null once the run is over, and where only one person decides. */
async function listOwnViews(run: SlicedRun): Promise<OwnRuns | null> {
  const { answers = [], review } = headOf(run)

  if (answers.length === 0 || (review !== null && (await everySlice(run, isDecided)))) {
    return null
  }

  const viewAs = (personId: string | null) => changeSlices(run, (slice) => viewRunAs(slice, personId))

  return {
    others: viewAs(null),
    byPerson: answers.flatMap(({ personId, verdict }) =>
      verdict === null ? [[personId, viewAs(personId)] as const] : []
    )
  }
}

/** Counts the accessibility issues that are open in the project once this run is there. The settled stories are counted already. */
function countIssues(run: SlicedRun): LineGatherer & { finish(this: void): number } {
  const isMain = isOnMain(headOf(run))
  let count = run.saved.countSettledIssues()

  return {
    add({ kinds, lines }) {
      const { results } = knowStates(run, kinds).slice

      for (const { knownIssues = [], newIssues = {}, shots } of lines) {
        const accepted = new Set(
          shots.flatMap(([mode, place]) => (results[place]!.decisions.violations === "accepted" ? [mode] : []))
        )

        const open = Object.entries(newIssues).flatMap(([rule, modes]) =>
          rule !== FAILED_CHECK && (isMain || modes.some((mode) => accepted.has(mode))) ? [rule] : []
        )

        count += new Set([...knownIssues, ...open]).size
      }
    },
    listStoryIds: () => [],
    finish: () => count
  }
}

/** Finds the new issues that a run holds back while it waits for a review, with the first story that has one. */
function countStopped(
  run: SlicedRun
): LineGatherer & { finish(this: void): { count: number; storyId: string } | null } {
  const waits = isWaiting(headOf(run))
  let found: { count: number; storyId: string } | null = null

  return {
    add({ kinds, lines }) {
      const { find, slice } = knowStates(run, kinds)

      for (const { id, newIssues, shots } of waits ? lines : []) {
        const places = shots.map(([, place]) => place)

        if (
          newIssues &&
          places.every((place) => slice.results[place]!.decisions.violations === null) &&
          find(places).shots.some(({ isChange }) => isChange)
        ) {
          found = { storyId: found?.storyId ?? id, count: (found?.count ?? 0) + Object.keys(newIssues).length }
        }
      }
    },
    listStoryIds: () => (found ? [found.storyId] : []),
    finish: () => found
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
