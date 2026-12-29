import { CommandError } from "@better-apps/refracto/commandError"
import { plural } from "@better-apps/refracto/plural"
import { uniqBy } from "es-toolkit"
import { z } from "zod"
import { findTextStream, print, printJson } from "../output.ts"
import { openAccount, type DashboardAccount } from "../project/openAccount.ts"
import { askProject, openDashboard, type DashboardProject } from "../project/openDashboard.ts"
import { quoteName } from "../repeatOption.ts"
import { confirmChange, saveChange, type ConfirmFlags } from "../saveChange.ts"
import { drawGroups } from "../screens/drawGroups.ts"
import type { Row } from "../screens/drawRows.ts"
import { systemKeys } from "../signIn/keyStore.ts"
import { readTerminal } from "../terminal/readTerminal.ts"
import { describeAge, firstLine } from "../viewRun.ts"
import { whileAsking } from "../whileAsking.ts"
import { findTeams } from "./openOrganization.ts"

const placeSchema = z.object({ id: z.string(), name: z.string() })

const projectSchema = placeSchema.extend({
  repository: z.string().nullable(),
  folder: z.string().nullable(),
  /** Null before the first run. */
  storyCount: z.number().nullable(),
  newestRun: z.object({ outcome: z.string(), startedAt: z.string() }).nullable(),
  /** The runs that need a review. */
  waiting: z.object({ count: z.number() }).nullable(),
  isSettingUp: z.boolean().default(false)
})

const teamSchema = z.object({
  id: z.string(),
  /** Null for everything that is in no team. */
  name: z.string().nullable(),
  projectCount: z.number(),
  /** Can be only the first few. */
  projects: z.array(projectSchema)
})

const organizationsSchema = z.array(
  z.object({
    id: z.string(),
    name: z.string().nullable(),
    teams: z.array(teamSchema),
    /** Everything, in an organization without teams. */
    projects: z.array(projectSchema)
  })
)

const detailsSchema = placeSchema.extend({
  repository: z.string(),
  isPrivate: z.boolean(),
  folder: z.string(),
  organization: z.object({ name: z.string(), teams: z.array(placeSchema) }),
  teamIds: z.array(z.string()),
  isOpenToEveryone: z.boolean(),
  canChange: z.boolean()
})

const firstRunSchema = z.object({ step: z.string().nullable(), problem: z.object({ kind: z.string() }).nullable() })

const setupResultSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("opened"), pullRequest: z.object({ number: z.number(), url: z.string() }) }),
  z.object({ kind: z.literal("notAllowed"), settingsUrl: z.string().nullable() }),
  z.object({ kind: z.literal("branchRefused") })
])

const usageSchema = z.object({ pushes: z.number(), storyFiles: z.number().nullable(), isPublic: z.boolean() })

type Project = z.infer<typeof projectSchema>

type Organizations = z.infer<typeof organizationsSchema>

type Details = z.infer<typeof detailsSchema>

export interface JsonFlag {
  json?: boolean
}

interface ListFlags extends JsonFlag {
  /** Only projects with this text in their name, their repository, or their team. */
  find?: string | undefined
  /** Only the projects of this team. */
  team?: string | undefined
}

/** What tests replace. */
const PARTS = { keys: systemKeys, now: () => new Date() }

/** Lists every project that the person can open, by team. */
export async function listProjects(
  { json = false, find, team }: ListFlags,
  { keys, now }: typeof PARTS = PARTS
): Promise<void> {
  const output = findTextStream()
  const terminal = await readTerminal(output)
  const load = async () => loadEverything(await openAccount(keys))
  const organizations = await whileAsking("Getting the projects", terminal, output, load())

  const groups = organizations.flatMap((organization) =>
    listGroups(organization, { find, team }).map((group) => ({ ...group, organization }))
  )

  if (json) {
    printJson({
      projects: uniqBy(
        groups.flatMap(({ organization, projects }) => projects.map((project) => ({ organization, project }))),
        ({ project }) => project.id
      ).map(({ organization, project }) => describeForScripts(project, organization))
    })

    return
  }

  const projects = groups.flatMap((group) => group.projects)
  const next = projects.find(({ waiting }) => waiting !== null) ?? projects[0]
  const hasSeveral = organizations.length > 1
  const [first] = organizations

  const nameGroup = ({ name, organization }: (typeof groups)[number]) =>
    [hasSeveral ? organization.name : null, name].filter(Boolean).join(", ")

  const isFiltered = find !== undefined || team !== undefined

  const view = {
    title: firstLine(hasSeveral ? "Projects" : (first?.name ?? "Projects")),
    groups: groups.map((group) => ({
      name: firstLine(nameGroup(group)),
      rows: group.projects.map((project) => describeRow(project, now()))
    })),
    empty: isFiltered ? "No projects like this" : "No projects yet",
    next: next
      ? [{ command: `refracto runs --project ${nameProject(next, projects)}`, reason: "See its runs" }]
      : [{ command: "refracto projects create", reason: "Create one for this folder" }]
  }

  print(drawGroups(isFiltered && !next ? { ...view, next: [] } : view, terminal))
}

/** Shows where a project is, who can open it, and whether it has runs. */
export async function showProject(
  name: string | undefined,
  { json = false }: JsonFlag,
  keys = systemKeys
): Promise<void> {
  const output = findTextStream()
  const terminal = await readTerminal(output)

  async function load() {
    const dashboard = await openDashboard(name, keys)
    const account = await openAccount(keys)
    const [details, firstRun] = await Promise.all([loadDetails(dashboard), loadFirstRun(account, dashboard.project.id)])

    return { details, firstRun, address: dashboard.address }
  }

  const { details, firstRun, address } = await whileAsking("Getting the project", terminal, output, load())

  if (json) {
    printJson({ ...describeDetails(details), setup: firstRun === null ? null : (firstRun.step ?? "done"), address })

    return
  }

  const isWaiting = firstRun?.step === "pullRequest"
  const shown = quoteName(name ?? details.id)

  const facts = [
    { name: "Repository", detail: details.repository },
    { name: "Folder", detail: details.folder },
    { name: "Open to", detail: describeAudience(details) },
    { name: "Setup", detail: describeSetup(firstRun) },
    { name: "Address", detail: address }
  ].filter(({ detail }) => detail !== "")

  const view = {
    title: firstLine(details.name),
    right: firstLine(details.organization.name),
    groups: [
      { name: "", rows: facts.map((fact) => ({ name: fact.name, details: [firstLine(fact.detail)], isWhole: true })) }
    ],
    empty: "",
    next: isWaiting
      ? [{ command: `refracto projects setup ${shown}`, reason: "Open a pull request with the workflow" }]
      : [{ command: `refracto runs --project ${shown}`, reason: "See its runs" }]
  }

  print(drawGroups(view, terminal))
}

/** Says how much a project would capture. */
export async function showUsage(
  name: string | undefined,
  { json = false }: JsonFlag,
  keys = systemKeys
): Promise<void> {
  const output = findTextStream()
  const terminal = await readTerminal(output)

  async function load() {
    const { project } = await openDashboard(name, keys)

    return { project, usage: await (await openAccount(keys)).read(`/api/projects/${project.id}/usage`, usageSchema) }
  }

  const { project, usage } = await whileAsking("Counting", terminal, output, load())
  const { pushes, storyFiles, isPublic } = usage

  if (json) {
    printJson({ project: { id: project.id, name: project.name }, pushes, storyFiles, public: isPublic })

    return
  }

  const rows = [
    { name: "Pushes in the last month", details: [String(pushes)] },
    { name: "Files with stories", details: [storyFiles === null ? "Only a build can count them" : String(storyFiles)] },
    { name: "Repository", details: [isPublic ? "Public" : "Private"] }
  ]

  print(drawGroups({ title: firstLine(project.name), groups: [{ name: "", rows }], empty: "", next: [] }, terminal))
}

/** Opens a pull request that adds the workflow, or updates it. */
export async function setUpProject(
  name: string | undefined,
  { json, captureOn = null }: JsonFlag & { captureOn?: string | null | undefined },
  keys = systemKeys
): Promise<void> {
  if (captureOn !== null && captureOn !== "refracto" && !/^https:\/\/\S+$/.test(captureOn)) {
    throw new CommandError("--capture-on takes refracto, or the address of your own capture service with https.", {
      code: "invalidOption"
    })
  }

  await saveChange({ json }, async () => {
    const dashboard = await openDashboard(name, keys)
    const { project } = dashboard
    const account = await openAccount(keys)

    const response = await account.ask(`/api/projects/${project.id}/pull-request`, {
      method: "POST",
      body: { captureOn }
    })

    const result = await dashboard.read(response, setupResultSchema)

    if (result.kind === "branchRefused") {
      throw new CommandError("The rules of the repository don't let Refracto add a branch.", {
        code: "notAllowed",
        next: "refracto init",
        nextReason: "Add the workflow yourself"
      })
    }

    if (result.kind === "notAllowed") {
      const place = result.settingsUrl === null ? "" : `: ${result.settingsUrl}`

      throw new CommandError(`An admin of the repository has to allow this first${place}`, { code: "notAllowed" })
    }

    const { number, url } = result.pullRequest

    return {
      answer: { project: { id: project.id, name: project.name }, pullRequest: { number, url } },
      view: { title: "Opened a pull request with the workflow", items: [{ name: `#${number}`, detail: url }], next: [] }
    }
  })
}

interface EditFlags extends JsonFlag {
  name?: string | undefined
  /** All teams that have it from now on, with commas in between. */
  teams?: string | undefined
  openTo?: "everyone" | "teams" | undefined
}

/** Changes what a project is called, and who can open it. */
export async function editProject(
  project: string | undefined,
  { json, name, teams, openTo }: EditFlags,
  keys = systemKeys
): Promise<void> {
  if (name === undefined && teams === undefined && openTo === undefined) {
    throw new CommandError("Say what to change: --name, --teams, or --open-to.", { code: "valueNeeded" })
  }

  if (name?.trim() === "") {
    throw new CommandError("Enter a name for the project.", { code: "valueNeeded" })
  }

  await saveChange({ json }, async () => {
    const dashboard = await openDashboard(project, keys)
    const { organization } = await loadDetails(dashboard)

    await dashboard.ask("project", {
      method: "PATCH",
      body: {
        name: name?.trim(),
        teamIds: teams === undefined ? undefined : findTeams(organization.teams, teams).map(({ id }) => id),
        isOpenToEveryone: openTo === undefined ? undefined : openTo === "everyone"
      }
    })

    const changed = await loadDetails(dashboard)

    return {
      answer: describeDetails(changed),
      view: {
        title: `Changed ${firstLine(changed.name)}`,
        items: [{ name: "Open to", detail: describeAudience(changed) }],
        next: []
      }
    }
  })
}

/** Deletes a project, with its runs and pictures. Returns the exit code. */
export async function deleteProject(name: string, flags: ConfirmFlags, keys = systemKeys): Promise<number> {
  return confirmChange(flags, async () => {
    const dashboard = await openDashboard(name, keys)
    const account = await openAccount(keys)
    const { project } = dashboard
    const [details, firstRun] = await Promise.all([loadDetails(dashboard), loadFirstRun(account, project.id)])

    return {
      question: {
        title: `Delete ${firstLine(details.name)} from ${firstLine(details.organization.name)}?`,
        detail:
          firstRun?.step === "pullRequest"
            ? "It has no runs yet."
            : "Its runs and pictures are gone then, for everyone.",
        action: "Delete"
      },
      async save() {
        await account.ask(`/api/projects/${project.id}`, { method: "DELETE" })

        return {
          answer: { deleted: { id: project.id, name: project.name } },
          view: { title: `Deleted ${firstLine(project.name)}`, items: [], next: [] }
        }
      }
    }
  })
}

/** The list has only the first few projects of each team, so this asks for the rest. */
export async function loadEverything({ read }: DashboardAccount): Promise<Organizations> {
  const organizations = await read("/api/projects", organizationsSchema)

  const complete = async (team: z.infer<typeof teamSchema>) =>
    team.projects.length < team.projectCount
      ? read(`/api/projects/teams/${encodeURIComponent(team.id)}`, teamSchema)
      : team

  return Promise.all(
    organizations.map(async (organization) => ({
      ...organization,
      teams: await Promise.all(organization.teams.map(complete))
    }))
  )
}

/** The groups of an organization, with only the projects that someone looks for. */
function listGroups({ teams, projects }: Organizations[number], { find = "", team }: Omit<ListFlags, "json">) {
  const groups = teams.length > 0 ? teams : [{ name: null, projects }]
  const has = (text: string | null) => text?.toLowerCase().includes(find.toLowerCase()) ?? false
  const isNamed = (project: Project) => [project.name, project.repository, project.folder].some(has)

  return groups
    .filter(({ name }) => team === undefined || name?.toLowerCase() === team.toLowerCase())
    .map((group) => ({
      name: group.name ?? (teams.length > 0 ? "In no team" : null),
      projects: group.projects.filter((project) => find === "" || has(group.name) || isNamed(project))
    }))
    .filter((group) => group.projects.length > 0)
}

async function loadDetails(dashboard: DashboardProject): Promise<Details> {
  return askProject(dashboard, "project/details", detailsSchema)
}

/** Returns null for someone who can only look at the project, because the setup isn't for them. */
async function loadFirstRun({ read }: DashboardAccount, id: string) {
  return read(`/api/projects/${id}/first-run`, firstRunSchema).catch((error: Error) => {
    if (error instanceof CommandError && error.code === "notAllowed") {
      return null
    }

    throw error
  })
}

/** Only an ID is clear when two projects have the same name. */
function nameProject({ id, name }: Project, all: readonly Project[]): string {
  const same = all.filter((project) => project.name.toLowerCase() === name.toLowerCase())

  return quoteName(same.every((project) => project.id === id) ? name : id)
}

/** The README explains every field. */
function describeForScripts(project: Project, { id: organizationId, name, teams }: Organizations[number]) {
  const { newestRun } = project

  return {
    id: project.id,
    name: project.name,
    organization: { id: organizationId, name },
    teams: teams.flatMap((team) =>
      team.name !== null && team.projects.some(({ id }) => id === project.id) ? [{ id: team.id, name: team.name }] : []
    ),
    repository: project.repository,
    folder: project.folder,
    storyCount: project.storyCount,
    newestRun: newestRun && { state: newestRun.outcome, startedAt: newestRun.startedAt },
    waitingRuns: project.waiting?.count ?? 0,
    needsSetup: project.isSettingUp
  }
}

/** The README explains every field. */
function describeDetails({ id, name, repository, folder, organization, isOpenToEveryone, ...details }: Details) {
  return {
    id,
    name,
    organization: organization.name,
    repository,
    private: details.isPrivate,
    folder: folder === "" ? null : folder,
    teams: organization.teams
      .filter((team) => details.teamIds.includes(team.id))
      .map((team) => ({ id: team.id, name: team.name })),
    openToEveryone: isOpenToEveryone
  }
}

function describeAudience({ organization, teamIds, isOpenToEveryone }: Details): string {
  if (isOpenToEveryone) {
    return `Everyone in ${organization.name}`
  }

  const names = organization.teams.filter(({ id }) => teamIds.includes(id)).map(({ name }) => name)

  return names.join(", ") || "Only admins"
}

function describeSetup(firstRun: z.infer<typeof firstRunSchema> | null): string {
  if (firstRun === null || firstRun.step === null) {
    return ""
  }

  if (firstRun.problem) {
    return "The first run stopped"
  }

  return firstRun.step === "pullRequest" ? "Waits for its workflow" : "Taking the first pictures"
}

function describeRow(project: Project, now: Date): Row {
  const { name, repository, folder, storyCount, newestRun } = project

  return {
    name: firstLine(name),
    details: [
      firstLine([repository, folder].filter(Boolean).join("/")),
      storyCount === null ? "" : plural(storyCount, "story", "stories"),
      newestRun ? describeAge(newestRun.startedAt, now) : ""
    ],
    marks: listMarks(project)
  }
}

function listMarks({ waiting, newestRun, isSettingUp }: Project): NonNullable<Row["marks"]> {
  if (waiting) {
    return [{ label: waiting.count === 1 ? "1 needs a review" : `${waiting.count} need a review`, tone: "changed" }]
  }

  if (isSettingUp) {
    return [{ label: "Needs its workflow", tone: "new" }]
  }

  return newestRun ? [] : [{ label: "No runs yet", tone: "dim" }]
}
