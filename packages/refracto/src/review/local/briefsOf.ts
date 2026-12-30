import { maxBy, orderBy } from "es-toolkit"
import { collect } from "../../collect.ts"
import type { SlicedRun } from "../../contracts/slicedRun.ts"
import { headOf } from "../../slicedRun.ts"
import type { BriefFilter, BriefPage, BriefStore, ComponentChange, RunBrief } from "../briefStore.ts"
import { briefRun, toApprovedState } from "./briefRun.ts"
import { describeRunChanges } from "./describeRunChanges.ts"
import { matches } from "./findRuns.ts"
import type { FindPicture } from "./pictures.ts"

interface Runs {
  list(this: void, limit: number, filter?: BriefFilter): Promise<readonly SlicedRun[]>
  findPicture: FindPicture
}

interface KnownRun {
  brief: RunBrief
  changes: readonly ComponentChange[]
}

/**
 * Reads the whole runs each time, for a place that has no database. It remembers what the listed runs change, so that a page
 * doesn't read them once more for its other questions.
 */
export function briefsOf({ list, findPicture }: Runs): BriefStore {
  const known = new Map<string, KnownRun>()

  const listChanges = () =>
    orderBy([...known.values()], [({ brief }) => brief.id], ["desc"]).flatMap(({ brief, changes }) =>
      changes.map((change) => ({ ...change, run: brief }))
    )

  async function remember(runs: readonly SlicedRun[], briefs: readonly RunBrief[]) {
    const changes = await Promise.all(runs.map((run) => collect(describeRunChanges(toApprovedState(run), findPicture))))
    briefs.forEach((brief, index) => known.set(brief.id, { brief, changes: changes[index]! }))
  }

  const listWaitingIn = (runIds: readonly string[]) =>
    listChanges().flatMap(({ run, componentId, waiting }) =>
      waiting && runIds.includes(run.id) ? [{ runId: run.id, componentId, waiting }] : []
    )

  const listApproved = (componentId: string) =>
    listChanges().flatMap(({ run, approved, componentId: id }) =>
      approved && id === componentId ? [{ run, ...approved }] : []
    )

  return {
    async find(limit, filter): Promise<BriefPage> {
      const runs = await list(limit, filter)
      const matching = runs.filter((run) => matches(headOf(run), filter ?? {}))
      const briefs = await Promise.all(matching.map((run) => briefRun(run, findPicture)))

      // A few runs of one branch would make the history of some components longer than that of others.
      if (filter?.branch === undefined) {
        await remember(matching, briefs)
      }

      return { briefs, next: runs.length < limit ? null : headOf(runs.at(-1)!).id }
    },
    listWaiting: async (runIds) =>
      listWaitingIn(runIds).map(({ runId, componentId, waiting: { changeId } }) => ({ runId, componentId, changeId })),
    listWaitingStories: async (runIds) =>
      listWaitingIn(runIds).flatMap(({ runId, waiting }) => waiting.stories.map((story) => ({ ...story, runId }))),
    findChangeDates: async (componentIds) =>
      new Map(
        componentIds.flatMap((id) => {
          const [newest] = listApproved(id)

          return newest ? [[id, newest.at] as const] : []
        })
      ),
    listApproved: async (componentId, limit) => listApproved(componentId).slice(0, limit),
    countOpenIssues: async (branches, before) =>
      Promise.all(
        before.map(async (id) => {
          const newest = await Promise.all(branches.map((branch) => list(1, { branch, before: id })))
          const run = maxBy(newest.flat(), (candidate) => Date.parse(headOf(candidate).startedAt))

          return run ? (await briefRun(run, findPicture)).openIssueCount : null
        })
      )
  }
}
