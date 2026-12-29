import { CommandError } from "@better-apps/refracto/commandError"
import { maxBy } from "es-toolkit"
import type { DashboardProject } from "./openDashboard.ts"
import { searchRuns, type DashboardRun, type RunQuestion } from "./searchRuns.ts"

/** Such as `2026-03-02T10-00-00-5123-1Z`. */
const RUN_ID = /^\d{4}-\d\d-\d\dT[\w-]+Z$/
const COMMIT = /^[\da-f]{7,64}$/

/** What someone can mean with a name for a run. */
export type RunName =
  | { type: "id"; id: string }
  | { type: "pullRequest"; number: number }
  | { type: "commit"; commit: string }
  | { type: "branch"; branch: string }

/** Reads the number of a pull request, the ID or the address of a run, a commit, or a branch. */
export function readRunName(name: string): RunName {
  const [, number] = /^#?(\d+)$/.exec(name) ?? []

  if (number !== undefined) {
    return { type: "pullRequest", number: Number(number) }
  }

  const id = /^https?:\/\/.*\/runs\/([\w-]+)/.exec(name)?.[1] ?? name

  if (id !== name || RUN_ID.test(id)) {
    return { type: "id", id }
  }

  return COMMIT.test(name) ? { type: "commit", commit: name } : { type: "branch", branch: name }
}

/** An address says which project it's about, too. */
export const readProjectOfRun = (name: string): string | undefined =>
  /^https?:\/\/[^/]+\/projects\/([a-z\d]+)\/runs\//.exec(name)?.[1]

/** Finds the ID of the newest run that someone means. */
export async function findRunId(dashboard: DashboardProject, typed: string): Promise<string> {
  const name = readRunName(typed)

  if (name.type === "id") {
    return name.id
  }

  const run = await findNewest(dashboard, name, typed)

  if (!run) {
    throw missingRun(typed)
  }

  return run.id
}

export const missingRun = (typed: string) =>
  new CommandError(`The dashboard has no run of ${/^\d+$/.test(typed) ? `#${typed}` : typed}.`, {
    code: "noRun",
    next: "refracto runs",
    nextReason: "See the newest ones"
  })

async function findNewest(
  dashboard: DashboardProject,
  name: Exclude<RunName, { type: "id" }>,
  typed: string
): Promise<DashboardRun | null> {
  const find = async (question: Omit<RunQuestion, "limit">) => {
    const { runs } = await searchRuns(dashboard, { ...question, limit: 1 })

    // The ones that still take pictures come first in the list, also when a newer one is done.
    return maxBy(runs, ({ startedAt }) => Date.parse(startedAt)) ?? null
  }

  switch (name.type) {
    case "pullRequest":
      return find({ pullRequest: name.number })
    case "branch":
      return find({ branch: name.branch })
    case "commit":
      // A branch can have a name that looks like a commit.
      return (await find({ branch: typed })) ?? find({ commit: name.commit })
  }
}
