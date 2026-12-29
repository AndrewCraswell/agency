import { checksSchema, type Checks } from "@better-apps/refracto/checks"
import { CommandError } from "@better-apps/refracto/commandError"
import { isEqual } from "es-toolkit"
import { z } from "zod"
import { RECENT_RUNS } from "./commands/sharedArguments.ts"
import { findTextStream, print, printJson } from "./output.ts"
import { needPullRequest, pullRequestSchema, type PullRequestLink } from "./project/needPullRequest.ts"
import { askProject, missingProject, openDashboard, type DashboardProject } from "./project/openDashboard.ts"
import { saveChange } from "./saveChange.ts"
import { drawGroups } from "./screens/drawGroups.ts"
import { systemKeys } from "./signIn/keyStore.ts"
import { readTerminal } from "./terminal/readTerminal.ts"
import { firstLine } from "./viewRun.ts"
import { whileAsking } from "./whileAsking.ts"

const settingsSchema = z.object({
  /** What runs use now, from the main branch. */
  settings: checksSchema,
  /** The open pull request that changes them. */
  proposal: z
    .object({ settings: checksSchema, pullRequest: z.object({ number: z.number(), url: z.string() }) })
    .nullable(),
  /** Why this person can't change them. */
  refusal: z.string().nullable()
})

/** Only what someone named. */
type SettingsChange = { [Key in keyof Checks]?: Checks[Key] | undefined }

interface SettingsFlags {
  json?: boolean | undefined
  /** The name or the ID of a project, if it isn't the one of this folder. */
  project?: string | undefined
}

/** Shows what the project's runs let pass, and what an open pull request changes about it. */
export async function showSettings({ json = false, project }: SettingsFlags, keys = systemKeys): Promise<void> {
  const output = findTextStream()
  const terminal = await readTerminal(output)

  async function load() {
    const dashboard = await openDashboard(project, keys)

    return { dashboard, loaded: await loadSettings(dashboard) }
  }

  const { dashboard, loaded } = await whileAsking("Getting the settings", terminal, output, load())
  const { settings, proposal, refusal } = loaded

  if (json) {
    printJson({ project: nameProject(dashboard), settings, proposal, canChange: refusal === null })

    return
  }

  const current = describeSettings(settings)

  const proposed = proposal && {
    name: `Once #${proposal.pullRequest.number} is merged`,
    rows: [
      ...describeSettings(proposal.settings).filter((row, index) => !isEqual(row, current[index])),
      { name: "Pull request", details: [proposal.pullRequest.url], isWhole: true }
    ]
  }

  const view = {
    title: firstLine(dashboard.project.name),
    groups: [{ name: "", rows: current }, ...(proposed ? [proposed] : [])],
    empty: "",
    next: refusal === null ? [{ command: "refracto settings set --help", reason: "See how to change them" }] : []
  }

  print(drawGroups(view, terminal))
}

/** Changes the settings in a pull request, because runs read them from the repository. */
export async function changeSettings(
  changes: SettingsChange,
  { json, project }: SettingsFlags,
  keys = systemKeys
): Promise<void> {
  if (Object.values(changes).every((value) => value === undefined)) {
    throw new CommandError("Say what to change: --ignore-below, --flaky-after, or --block-new-issues.", {
      code: "valueNeeded"
    })
  }

  await saveChange({ json }, async () => {
    const dashboard = await openDashboard(project, keys)
    const { settings: current, proposal, refusal } = await loadSettings(dashboard)

    if (refusal !== null) {
      throw new CommandError(refusal, { code: "notAllowed" })
    }

    const saved = proposal?.settings ?? current
    const settings = mergeSettings(saved, changes)

    if (isEqual(settings, saved)) {
      return describeSaved(dashboard, settings, proposal?.pullRequest ?? null, "Nothing to change")
    }

    const response = await dashboard.ask("checks/pull-request", { method: "POST", body: settings })

    if (!response) {
      throw missingProject()
    }

    const pullRequest = needPullRequest(await dashboard.read(response, pullRequestSchema))

    return describeSaved(
      dashboard,
      settings,
      pullRequest,
      proposal ? "Updated the pull request with the settings" : "Opened a pull request with the settings"
    )
  })
}

const loadSettings = async (dashboard: DashboardProject) => askProject(dashboard, "checks", settingsSchema)

function mergeSettings(saved: Checks, changes: SettingsChange): Checks {
  const {
    ignoreBelowPercent = saved.ignoreBelowPercent,
    flakyAfterRuns = saved.flakyAfterRuns,
    blocksNewIssues = saved.blocksNewIssues
  } = changes

  return { ignoreBelowPercent, flakyAfterRuns, blocksNewIssues }
}

const nameProject = ({ project: { id, name } }: DashboardProject) => ({ id, name })

/** The README explains every field. */
function describeSaved(
  dashboard: DashboardProject,
  settings: Checks,
  pullRequest: PullRequestLink | null,
  title: string
) {
  return {
    answer: { project: nameProject(dashboard), settings, pullRequest },
    view: {
      title,
      items: [
        ...describeSettings(settings).map(({ name, details }) => ({ name, detail: details.join("") })),
        ...(pullRequest ? [{ name: `#${pullRequest.number}`, detail: pullRequest.url }] : [])
      ],
      next: []
    }
  }
}

/** Uses the words of the dashboard. */
function describeSettings({ ignoreBelowPercent, flakyAfterRuns, blocksNewIssues }: Checks) {
  return [
    {
      name: "Ignore changes smaller than",
      details: [ignoreBelowPercent === 0 ? "Ignore nothing" : `${ignoreBelowPercent}%`]
    },
    {
      name: "Call a story flaky after",
      details: [flakyAfterRuns === null ? "Never" : `${flakyAfterRuns} of ${RECENT_RUNS} runs`]
    },
    { name: "Block new accessibility issues", details: [blocksNewIssues ? "On" : "Off"] }
  ]
}
