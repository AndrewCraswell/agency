import { listFolders } from "../src/review/listFolders.ts"
import type { OrganizationTeam, ProjectSummary } from "../src/review/model.ts"
import { ProjectTakenError } from "../src/review/projectTaken.ts"
import type { ReviewSource } from "../src/review/source.ts"
import { demoFirstRun, PULL_REQUEST, WAITING_FOR_GITHUB } from "./demoFirstRun.ts"
import type { DemoProjectOutline } from "./demoProjects.ts"
import { findDemoStorybooks, listDemoFiles, listDemoRepositories, TAKEN_REPOSITORY } from "./demoRepositories.ts"

const ACCOUNTS = [
  { id: "contoso", name: "contoso", isWaiting: false },
  { id: "ada-kowalski", name: "ada-kowalski", isWaiting: false }
]

const PUBLIC_REPOSITORY = "contoso/travel-guides"
const NEW_REPOSITORY = "contoso/partner-portal"
const PUSHES = 240
const DASHBOARD_URL = "https://refracto.example.com"

export interface DemoNewProjects {
  /** The newest first. They stay until the page is loaded again. */
  listCreated: () => readonly DemoProjectOutline[]
  deleted: ReadonlySet<string>
  actions: Pick<
    ReviewSource,
    | "checkCaptureService"
    | "createProject"
    | "deleteProject"
    | "findStorybooks"
    | "listFolders"
    | "listRepositories"
    | "loadNewProjectOptions"
    | "loadFirstRun"
    | "loadProjectSetup"
    | "loadProjectUsage"
    | "openSetupPullRequest"
  >
}

export interface DemoNewProjectsOptions {
  isCrowded: boolean
  readOrganization: () => string
  listTeams: () => readonly OrganizationTeam[]
  listProjects: () => readonly ProjectSummary[]
}

/** Lets someone create projects in the demo's organization, and set them up. */
export function createDemoNewProjects({
  isCrowded,
  readOrganization,
  listTeams,
  listProjects
}: DemoNewProjectsOptions): DemoNewProjects {
  let created: readonly DemoProjectOutline[] = []
  const deleted = new Set<string>()
  /** The projects whose workflow is in a pull request. */
  const proposed = new Set<string>()
  /** How often someone asked for the first run of a project. */
  const asked = new Map<string, number>()

  const findProject = (repository: string, folder: string) =>
    listProjects().find((project) => project.repository === repository && (project.folder ?? "") === folder) ?? null

  return {
    listCreated: () => created,
    deleted,
    actions: {
      loadNewProjectOptions: async () => ({
        organizations: [
          {
            id: "contoso",
            name: readOrganization(),
            canCreate: true,
            teams: listTeams()
          }
        ],
        isConnected: true,
        accounts: ACCOUNTS.map((account) => ({
          ...account,
          pictureUrl: "",
          settingsUrl: `https://github.com/organizations/${account.name}/settings/installations`
        })),
        addAccountUrl: "https://github.com/apps/refracto/installations/new"
      }),
      listRepositories: async (accountId) => listDemoRepositories(accountId, isCrowded),
      findStorybooks: async (repository) =>
        findDemoStorybooks(repository).map((storybook) => ({
          ...storybook,
          project: findProject(repository, storybook.folder)
        })),
      listFolders: async (repository, parent) =>
        listFolders(
          listDemoFiles(repository),
          findDemoStorybooks(repository).map(({ folder }) => folder),
          parent
        ),
      async createProject({ repository, folder, name, teamIds, isOpenToEveryone }) {
        if (repository === TAKEN_REPOSITORY || findProject(repository, folder)) {
          throw new ProjectTakenError()
        }

        const projectId = `new${created.length + 1}`
        created = [
          { id: projectId, name, repository, ...(folder && { folder }), teamIds, isOpenToEveryone },
          ...created
        ]

        return { projectId }
      },
      async loadProjectSetup(id) {
        const project = listProjects().find((candidate) => candidate.id === id && candidate.isSettingUp)

        if (!project?.repository) {
          return null
        }

        const { name, repository, folder } = project
        const neighbor = listProjects().find((other) => other.repository === repository && other.newestRun)

        return {
          id,
          name,
          repository,
          repositoryUrl: `https://github.com/${repository}`,
          folder: folder ?? "",
          mainBranch: "main",
          dashboardUrl: DASHBOARD_URL,
          workflowFile: neighbor ? describeWorkflow(neighbor.folder ?? "") : null,
          pullRequest: proposed.has(id) ? PULL_REQUEST : null,
          canPush: true
        }
      },
      async openSetupPullRequest(id) {
        proposed.add(id)

        return { kind: "opened", pullRequest: PULL_REQUEST }
      },
      async loadFirstRun(id) {
        const project = listProjects().find((candidate) => candidate.id === id && candidate.isSettingUp)

        if (!project) {
          return null
        }

        if (!created.some((outline) => outline.id === id)) {
          return WAITING_FOR_GITHUB
        }

        const count = asked.get(id) ?? 0
        asked.set(id, count + 1)

        return demoFirstRun(count)
      },
      async loadProjectUsage(id) {
        const { repository = null, folder = null } = listProjects().find((candidate) => candidate.id === id) ?? {}
        const storybooks = repository ? findDemoStorybooks(repository) : []

        return {
          pushes: repository === NEW_REPOSITORY ? 0 : PUSHES,
          storyFiles: storybooks.find((storybook) => storybook.folder === (folder ?? ""))?.storyFiles ?? null,
          isPublic: repository === PUBLIC_REPOSITORY
        }
      },
      async deleteProject(id) {
        deleted.add(id)
      },
      checkCaptureService: async (address) => ({ answers: !address.includes("nowhere") })
    }
  }
}

/** The file that a project in this folder added to its repository. */
function describeWorkflow(folder: string): string {
  return `name: Refracto

on:
  pull_request:
  push:
    branches: [main]

permissions:
  contents: read
  id-token: write

jobs:
  ${folder.split("/").at(-1) || "storybook"}:
    uses: betterapps-hq/refracto-action/.github/workflows/review.yml@v0
    with:
      folder: ${folder || "."}
      dashboard: ${DASHBOARD_URL}
      capture-on: refracto
`
}
