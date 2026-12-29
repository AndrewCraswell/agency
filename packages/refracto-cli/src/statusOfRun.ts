import path from "node:path"
import { CommandError } from "@better-apps/refracto/commandError"
import { DATA_DIR, ignoreLocalData } from "@better-apps/refracto/project/dataDir"
import { openProject } from "./openProject.ts"
import { findTextStream } from "./output.ts"
import { readProjectOfRun, readRunName } from "./project/findRun.ts"
import { loadDashboardRun } from "./project/loadDashboardRun.ts"
import { openDashboard, picturesIn, type DashboardProject } from "./project/openDashboard.ts"
import { repeatOption, repeatProject } from "./repeatOption.ts"
import { systemKeys, type KeyStore } from "./signIn/keyStore.ts"
import { reportDashboardRun, reportFetchedRun } from "./status.ts"
import { readTerminal } from "./terminal/readTerminal.ts"
import { whileAsking } from "./whileAsking.ts"

export interface OtherRunFlags {
  json?: boolean
  all?: boolean
  /** The run, in any of the ways that people name one. Without it, the newest one of the project. */
  run?: string | undefined
  project?: string | undefined
}

/** Says how a run that isn't on this computer stands. Returns the exit code. */
export async function statusOfRun(flags: OtherRunFlags, keys: KeyStore = systemKeys): Promise<number> {
  const { json, all, run: name } = flags
  const dashboard = await openDashboardFor(flags, keys)

  if (!dashboard) {
    return statusFromGithub(flags)
  }

  const output = findTextStream()
  const terminal = await readTerminal(output)
  const saved = await whileAsking("Getting the run", terminal, output, loadDashboardRun(dashboard, name))
  const folder = path.posix.join(DATA_DIR, "cache", `run-${saved.run.id}`)

  const { address } = dashboard

  // Only a script gets copies of the pictures.
  if (json) {
    await ignoreLocalData()
  }

  // An address says which project it's about, and the ID of another run doesn't.
  const place = repeatProject(flags.project ?? (name && readProjectOfRun(name)))

  return reportDashboardRun(
    saved,
    { blobs: picturesIn(dashboard), folder },
    { json, all, address, place, name: `${repeatOption("run", name)}${repeatProject(flags.project)}` }
  )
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

async function statusFromGithub({ json, all, run = "" }: OtherRunFlags): Promise<number> {
  const pullRequest = Number(run.replace("#", ""))
  const project = await openProject()

  return project.fetchRun(pullRequest, ({ run: fetched, ...places }) =>
    reportFetchedRun(fetched, places, { json, all, run: pullRequest })
  )
}
