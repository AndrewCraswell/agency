import path from "node:path"
import { CommandError } from "@better-apps/refracto/commandError"
import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { DATA_DIR, ignoreLocalData } from "@better-apps/refracto/project/dataDir"
import { runAddress } from "@better-apps/refracto/reviewAddress"
import type { PicturePlaces } from "./exportPicture.ts"
import { openProject } from "./openProject.ts"
import { findTextStream } from "./output.ts"
import { readProjectOfRun, readRunName } from "./project/findRun.ts"
import { loadDashboardRun, type DashboardRunRecord } from "./project/loadDashboardRun.ts"
import { openDashboard, picturesIn, type DashboardProject } from "./project/openDashboard.ts"
import { repeatOption, repeatProject } from "./repeatOption.ts"
import { systemKeys, type KeyStore } from "./signIn/keyStore.ts"
import { readTerminal } from "./terminal/readTerminal.ts"
import { whileAsking } from "./whileAsking.ts"

export interface OtherRunFlags {
  /** The run, in any of the ways that people name one. Without it, the newest one of the project. */
  run?: string | undefined
  project?: string | undefined
}

/** A run that isn't one of this computer. */
export interface OtherRun {
  run: RunRecord
  places: PicturePlaces
  /** The options that name it again in the next command, with a space in front. */
  options: string
  /**
   * The same with the ID of the run, for a decision. The number of a pull request can mean a newer run by then, with
   * pictures that nobody has seen. Null when nobody can decide on this run.
   */
  decideOptions: string | null
  /** The same for the newest run of the branch, when that one replaced this run. */
  newestOptions: string | null
  /** Null for a run that comes from the files on GitHub. */
  dashboard: (Pick<DashboardRunRecord, "reviewers"> & RunInDashboard) | null
}

export interface RunInDashboard {
  /** The project's own address. */
  projectAddress: string
  outcome: string
  /** The newest run of the branch, for a run that it replaced. */
  replacedBy: string | null
}

/** What a script gets about a run in the dashboard. The README explains every field. */
export function describeDashboardRun({ id, pullRequest = null }: RunRecord, dashboard: RunInDashboard | null) {
  return (
    dashboard && {
      id,
      state: dashboard.outcome,
      pullRequest,
      replacedBy: dashboard.replacedBy,
      address: runAddress(dashboard.projectAddress, id)
    }
  )
}

export const isOtherRun = ({ run, project }: OtherRunFlags) => run !== undefined || project !== undefined

/** Whether nobody has to decide on a run anymore, so that the dashboard refuses it. */
export const isOver = ({ outcome }: Pick<RunInDashboard, "outcome">) => outcome === "closed" || outcome === "replaced"

/**
 * Names exactly this run in the next command. An address says which project it's about, and the ID of another run doesn't.
 */
export const repeatRun = (id: string, { run, project = run && readProjectOfRun(run) }: OtherRunFlags) =>
  `${repeatOption("run", id)}${repeatProject(project)}`

/** Gets a run that isn't on this computer. Its pictures only stay readable until `read` is done. */
export async function readOtherRun<Result>(
  flags: OtherRunFlags,
  read: (other: OtherRun) => Promise<Result>,
  keys: KeyStore = systemKeys
): Promise<Result> {
  const { run: name } = flags
  const options = `${repeatOption("run", name)}${repeatProject(flags.project)}`
  const dashboard = await openDashboardFor(flags, keys)

  if (!dashboard) {
    const project = await openProject()

    return project.fetchRun(Number(name?.replace("#", "")), ({ run, ...places }) =>
      read({ run, places, options, decideOptions: null, newestOptions: null, dashboard: null })
    )
  }

  const output = findTextStream()
  const terminal = await readTerminal(output)
  const loading = loadDashboardRun(dashboard, name)
  const { run, ...rest } = await whileAsking("Getting the run", terminal, output, loading)
  const folder = path.posix.join(DATA_DIR, "cache", `run-${run.id}`)
  await ignoreLocalData()

  return read({
    run,
    places: { blobs: picturesIn(dashboard), folder },
    options,
    decideOptions: isOver(rest) ? null : repeatRun(run.id, flags),
    newestOptions: rest.replacedBy === null ? null : repeatRun(rest.replacedBy, flags),
    dashboard: { ...rest, projectAddress: dashboard.address }
  })
}

/**
 * Opens the dashboard. Returns null for the number of a pull request when that isn't possible, because GitHub has the
 * pictures of those, too.
 */
async function openDashboardFor({ run, project }: OtherRunFlags, keys: KeyStore): Promise<DashboardProject | null> {
  const isChosen = project !== undefined || Boolean(process.env.REFRACTO_PROJECT)
  const isOnGithub = !isChosen && run !== undefined && readRunName(run).type === "pullRequest"

  try {
    return await openDashboard(project ?? (run && readProjectOfRun(run)), keys)
  } catch (error) {
    const isMissing =
      error instanceof CommandError && (error.code === "signInNeeded" || error.code === "projectNotFound")

    if (isOnGithub && isMissing) {
      return null
    }

    throw error
  }
}
