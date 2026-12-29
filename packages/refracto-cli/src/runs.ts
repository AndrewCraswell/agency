import { nameState } from "./nameState.ts"
import { findTextStream, print, printJson } from "./output.ts"
import { findRunId } from "./project/findRun.ts"
import { openDashboard, type DashboardProject } from "./project/openDashboard.ts"
import { RUN_STATES, searchRuns, type DashboardRun, type RunPage, type RunState } from "./project/searchRuns.ts"
import { repeatOption, repeatProject } from "./repeatOption.ts"
import { drawRuns } from "./screens/drawRuns.ts"
import type { NextCommand } from "./screens/page.ts"
import type { ListedRun } from "./screens/runLines.ts"
import { systemKeys } from "./signIn/keyStore.ts"
import { readTerminal } from "./terminal/readTerminal.ts"
import { describeAge, firstLine } from "./viewRun.ts"
import { whileAsking } from "./whileAsking.ts"

const MANY_RUNS = 20

/** Nobody has to look at these, because a newer run of the same branch has results. */
const USUAL_STATES = RUN_STATES.filter((state) => state !== "replaced")

export interface RunsFlags {
  json?: boolean
  /** The name or the ID of a project, if it isn't the one of this folder. */
  project?: string | undefined
  branch?: string | undefined
  author?: string | undefined
  state?: RunState | undefined
  /** A run, in one of the ways that `--run` takes. */
  before?: string | undefined
  limit?: number | undefined
}

/** What tests replace. */
const PARTS = { keys: systemKeys, now: () => new Date() }

/** Lists the runs of a project in the dashboard. */
export async function listRuns(flags: RunsFlags, { keys, now }: typeof PARTS = PARTS): Promise<void> {
  const { json = false, project, branch, author, state, before, limit = MANY_RUNS } = flags
  const output = findTextStream()
  const terminal = await readTerminal(output)

  async function find(): Promise<{ dashboard: DashboardProject; page: RunPage }> {
    const dashboard = await openDashboard(project, keys)

    const page = await searchRuns(dashboard, {
      limit,
      branch,
      author,
      states: state ? [state] : USUAL_STATES,
      before: before === undefined ? undefined : await findRunId(dashboard, before)
    })

    return { dashboard, page }
  }

  const { dashboard, page } = await whileAsking("Getting the runs", terminal, output, find())

  if (json) {
    printJson({
      project: { id: dashboard.project.id, name: dashboard.project.name },
      runs: page.runs.map((run) => describeForScripts(run, dashboard)),
      next: page.next
    })

    return
  }

  const pick = (matches: (run: DashboardRun) => boolean) =>
    page.runs.filter(matches).map((run) => describeListedRun(run, now()))

  const isFiltered = [branch, author, state, before].some((value) => value !== undefined)

  const view = {
    project: firstLine(dashboard.project.name),
    waiting: pick(({ outcome }) => outcome === "review"),
    capturing: pick(({ outcome }) => outcome === "capturing"),
    done: page.runs
      .filter(({ outcome }) => outcome !== "review" && outcome !== "capturing")
      .map((run) => ({ ...describeListedRun(run, now()), state: nameState(run.outcome) })),
    empty: describeEmpty(page, isFiltered),
    // Without this, a short list looks like all there is.
    note:
      page.next !== null && page.runs.length < limit ? "There can be more. Only the newest runs were searched." : "",
    next: suggestNext(page, flags, isFiltered)
  }

  print(drawRuns(view, terminal))
}

/** Describes a run for a list. Its texts come from commits, so they can hold anything. */
export function describeListedRun(
  { title, branch, pullRequest, author, startedAt }: DashboardRun,
  now: Date
): ListedRun {
  return {
    name: pullRequest ? `#${pullRequest.number}` : firstLine(branch),
    title: firstLine(title),
    author: firstLine(author?.name ?? ""),
    age: describeAge(startedAt, now)
  }
}

/** The README explains every field. */
function describeForScripts(run: DashboardRun, { address }: DashboardProject) {
  const { id, title, branch, pullRequest, commit, author, outcome, startedAt, counts } = run

  return {
    id,
    state: outcome,
    title,
    branch,
    pullRequest,
    commit: commit.id,
    author: author?.name ?? null,
    startedAt,
    counts,
    address: `${address}/runs/${id}`
  }
}

function describeEmpty({ next }: RunPage, isFiltered: boolean): string {
  if (!isFiltered) {
    return "No runs yet"
  }

  return next === null ? "No runs like this" : "None of the newest runs is like this"
}

function suggestNext({ runs, next }: RunPage, flags: RunsFlags, isFiltered: boolean): NextCommand[] {
  const waiting = runs.find(({ outcome }) => outcome === "review")
  const place = repeatProject(flags.project)

  if (runs.length === 0 && !isFiltered) {
    return [
      { command: "refracto run", reason: "Take the first pictures" },
      { command: "refracto init", reason: "Take them in every pull request" }
    ]
  }

  return [
    ...(waiting ? [{ command: `refracto status --run ${nameRun(waiting)}${place}`, reason: "See what changed" }] : []),
    ...(next === null
      ? []
      : [
          {
            command: `refracto runs${repeatFilters(flags)} --before ${nameLast(runs, next, isFiltered)}${place}`,
            reason: "See older ones"
          }
        ])
  ]
}

/**
 * People remember the number of a pull request better than an ID. It only stands for the last run of the list when nothing
 * is left out above it, because it means the newest run of that pull request.
 */
function nameLast(runs: readonly DashboardRun[], next: string, isFiltered: boolean): string {
  const number = runs.at(-1)?.pullRequest?.number
  const isClear = runs.filter(({ pullRequest }) => pullRequest?.number === number).length === 1

  return number !== undefined && isClear && !isFiltered ? String(number) : next
}

const nameRun = ({ id, pullRequest }: DashboardRun) => pullRequest?.number ?? id

/** The next page has to be about the same runs. */
function repeatFilters({ branch, author, state, limit }: RunsFlags): string {
  return Object.entries({ branch, author, state, limit })
    .map(([name, value]) => repeatOption(name, value))
    .join("")
}
