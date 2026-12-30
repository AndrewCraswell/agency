import { omit, pick } from "es-toolkit"
import type { RunRecord } from "../../contracts/runRecord.ts"
import type { BriefFilter, BriefPage, BriefStore, RunBrief, RunView } from "../briefStore.ts"
import { describeNote, describeView } from "./describeRun.ts"
import { matches } from "./findRuns.ts"
import { listApprovals } from "./listPastApprovers.ts"
import type { FindPicture } from "./pictures.ts"
import { isOver, viewRunAs } from "./showOwnDecisions.ts"

/** Works out once what every list needs of a run, whoever is looking. */
export async function briefRun(run: RunRecord, findPicture: FindPicture): Promise<RunBrief> {
  const { answers } = run
  const [view, ownViews] = await Promise.all([describeView(run, findPicture), describeOwnViews(run, findPicture)])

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
    view,
    ...(ownViews && { ownViews })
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

interface Runs {
  list(this: void, limit: number, filter?: BriefFilter): Promise<readonly RunRecord[]>
  brief(this: void, run: RunRecord): Promise<RunBrief>
}

/** Reads the whole runs each time, for a place that keeps nothing else about them. */
export function briefsOf({ list, brief }: Runs): BriefStore {
  return {
    async find(limit, filter): Promise<BriefPage> {
      const runs = await list(limit, filter)

      return {
        briefs: await Promise.all(runs.filter((run) => matches(run, filter ?? {})).map(brief)),
        next: runs.length < limit ? null : runs.at(-1)!.id
      }
    }
  }
}
