import { listFolders } from "../src/review/listFolders.ts"
import type { ProjectSummary } from "../src/review/model.ts"
import { ProjectTakenError } from "../src/review/projectTaken.ts"
import type { ReviewSource } from "../src/review/source.ts"
import { DEMO_TEAMS, type DemoProjectOutline } from "./demoProjects.ts"
import { findDemoStorybooks, listDemoFiles, listDemoRepositories, TAKEN_REPOSITORY } from "./demoRepositories.ts"

const ACCOUNTS = [
  { id: "contoso", name: "contoso", isWaiting: false },
  { id: "ada-kowalski", name: "ada-kowalski", isWaiting: false }
]

export interface DemoNewProjects {
  /** The newest first. They stay until the page is loaded again. */
  listCreated: () => readonly DemoProjectOutline[]
  actions: Pick<
    ReviewSource,
    "createProject" | "findStorybooks" | "listFolders" | "listRepositories" | "loadNewProjectOptions"
  >
}

export interface DemoNewProjectsOptions {
  isCrowded: boolean
  listProjects: () => readonly ProjectSummary[]
}

/** Lets someone create projects in the demo's company. */
export function createDemoNewProjects({ isCrowded, listProjects }: DemoNewProjectsOptions): DemoNewProjects {
  let created: readonly DemoProjectOutline[] = []

  const findProject = (repository: string, folder: string) =>
    listProjects().find((project) => project.repository === repository && (project.folder ?? "") === folder) ?? null

  return {
    listCreated: () => created,
    actions: {
      loadNewProjectOptions: async () => ({
        companies: [
          {
            id: "contoso",
            name: "Contoso",
            canCreate: true,
            teams: DEMO_TEAMS.map(({ id, name, isMine }) => ({ id, name, isMine }))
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
      async createProject({ repository, folder, name, teamIds }) {
        if (repository === TAKEN_REPOSITORY || findProject(repository, folder)) {
          throw new ProjectTakenError()
        }

        const projectId = `new${created.length + 1}`
        created = [{ id: projectId, name, repository, ...(folder && { folder }), teamIds }, ...created]

        return { projectId }
      }
    }
  }
}
