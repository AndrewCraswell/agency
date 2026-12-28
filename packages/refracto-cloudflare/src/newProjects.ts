import { ExpiredConnectionError } from "@better-apps/refracto/contracts/expiredConnection"
import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import type { RepositoryList } from "@better-apps/refracto/contracts/repositoryList"
import { findStorybooks, type FoundStorybook } from "@better-apps/refracto/review/findStorybooks"
import { listFolders } from "@better-apps/refracto/review/listFolders"
import type { NewProjectOptions, ProjectOrganization, ProjectStorybook } from "@better-apps/refracto/review/model"
import { ProjectTakenError } from "@better-apps/refracto/review/projectTaken"
import { newProjectSchema } from "@better-apps/refracto/review/schemas"
import { attempted } from "./attempted.ts"
import { listOrganizations } from "./listOrganizations.ts"
import type { Members } from "./members.ts"
import { createMemory } from "./memory.ts"
import type { OrganizationRecords, Person } from "./organizationRecords.ts"
import {
  disconnected,
  isRefusal,
  needRepositories,
  needRepositoryAccess,
  NOT_ANSWERING,
  notAnswering,
  refuseWith,
  type Refusal
} from "./projectAccess.ts"
import { summarize, type Look } from "./projectLists.ts"
import { refuse } from "./sameSite.ts"
import type { Reviewer } from "./signIn.ts"

const OPTIONS = "/api/new-project"
const PROJECTS = "/api/projects"
const REPOSITORIES = /^\/api\/accounts\/([\w-]+)\/repositories$/
const FILES = /^\/api\/repositories\/([\w.-]+)%2F([\w.-]+)\/(folders|storybooks)$/i

/** An owner and a name. Two dots would lead to another address of the service. */
const REPOSITORY = /^(?!\.{1,2}\/)[\w.-]+\/(?!\.{1,2}$)[\w.-]+$/

const PURPOSE = "to create a project"

/** Someone who looks for a folder opens one after the other, and reading a large repository takes 20 seconds. */
const FILES_LIFE_MS = 60_000

/** The list of a large repository has 10 MB, and a Worker has 128 MB for everything. */
const MOST_REPOSITORIES = 3

export interface NewProjectsOptions {
  /** The service with the repositories. */
  host: Pick<RepositoryHost, "address" | "name" | "readAccess" | "repositories">
  /** Where someone lets Refracto into another account there. */
  addAccountUrl: string
  members: Pick<Members, "listRoles">
  records: Pick<OrganizationRecords, "addProject" | "findOrganizations" | "findEmployers">
}

/** Answers the page where someone creates a project. */
export interface NewProjects {
  /** Returns null for every other address. */
  answer(request: Request, reviewer: Reviewer, openId: Look["openId"]): Promise<Response | null>
}

interface FoundFiles {
  paths: readonly string[]
  storybooks: readonly FoundStorybook[]
}

export function newProjects({ host, addAccountUrl, members, records }: NewProjectsOptions): NewProjects {
  const recent = createMemory<FoundFiles>({ lifeMs: FILES_LIFE_MS, most: MOST_REPOSITORIES })

  /** Only admins see teams that they aren't in, because a team's name can tell about a project that someone shouldn't know. */
  async function findOrganizations(person: Person): Promise<readonly ProjectOrganization[]> {
    const roles = await members.listRoles(person.id)
    const organizations = await records.findEmployers(person, Array.from(roles.keys()))

    return organizations.map(({ id, workosId, name, teams }) => {
      const role = roles.get(workosId)

      return {
        id,
        name,
        canCreate: role === "admin" || role === "reviewer",
        teams: role === "admin" ? teams : teams.filter(({ isMine }) => isMine)
      }
    })
  }

  /** Everything is read with the person's own account, so nobody sees more of a repository here than there. */
  async function askHost<Answer>(
    reviewer: Reviewer,
    read: (repositories: RepositoryList) => Promise<Answer | Refusal>
  ): Promise<{ answer: Answer } | Refusal> {
    const repositories = await needRepositories(reviewer, host, PURPOSE)

    if (isRefusal(repositories)) {
      return repositories
    }

    const answer = await attempted(read(repositories))

    if (answer instanceof ExpiredConnectionError) {
      return disconnected(host.name)
    }

    if (answer instanceof Error) {
      console.error("Nobody could read the repositories for a new project.", answer)

      return { isGranted: false, status: 503, message: notAnswering(host.name) }
    }

    return answer instanceof Object && isRefusal(answer) ? answer : { answer }
  }

  async function answerOptions(reviewer: Reviewer): Promise<Response> {
    const organizations = await findOrganizations(reviewer)
    const nothing: NewProjectOptions = { organizations, isConnected: false, accounts: [], addAccountUrl }

    if (!organizations.some(({ canCreate }) => canCreate)) {
      return Response.json(nothing)
    }

    const found = await askHost(reviewer, (repositories) => repositories.listAccounts())

    if (isRefusal(found)) {
      return found.status === 503 ? refuseWith(found) : Response.json(nothing)
    }

    const accounts = found.answer.map((account) => ({ ...account, isWaiting: false }))

    return Response.json({ ...nothing, isConnected: true, accounts } satisfies NewProjectOptions)
  }

  async function answerRepositories(accountId: string, reviewer: Reviewer): Promise<Response> {
    const found = await askHost(reviewer, (repositories) => repositories.listRepositories(accountId))

    return isRefusal(found) ? refuseWith(found) : Response.json(found.answer)
  }

  async function readFiles(repositories: RepositoryList, path: string): Promise<FoundFiles> {
    const files = repositories.openFiles(path)
    const paths = await files.list()
    const storybooks = await findStorybooks({ ...files, list: async () => paths }, path.split("/")[1] ?? path)

    return { paths, storybooks }
  }

  /** With `isNew`, it reads them again, for someone who has just added a Storybook. */
  async function findFiles(path: string, reviewer: Reviewer, { isNew }: { isNew: boolean }) {
    return askHost(reviewer, async (repositories): Promise<FoundFiles | Refusal> => {
      const access = await needRepositoryAccess(reviewer, host, { path }, PURPOSE)

      if (isRefusal(access)) {
        return access
      }

      if (!access.canRead) {
        return { isGranted: false, status: 403, message: `Your ${host.name} account can’t open ${path}.` }
      }

      const key = `${reviewer.id} ${path}`
      const known = isNew ? undefined : recent.read(key)

      return known ?? recent.keep(key, await readFiles(repositories, path))
    })
  }

  async function answerStorybooks(path: string, reviewer: Reviewer, openId: string | null): Promise<Response> {
    const found = await findFiles(path, reviewer, { isNew: true })

    if (isRefusal(found)) {
      return refuseWith(found)
    }

    const place = await askHost(reviewer, (repositories) => repositories.findPlace(path))

    if (isRefusal(place)) {
      return refuseWith(place)
    }

    // A project keeps the name that its repository had when someone created it, so only the ID says which ones are here.
    const { id } = place.answer
    const organizations = await listOrganizations({ person: reviewer, members, records })

    const projects = organizations.flatMap((organization) =>
      organization.projects.filter((project) => project.host === host.address && project.repositoryId === id)
    )

    return Response.json(
      found.answer.storybooks.map((storybook): ProjectStorybook => {
        const project = projects.find(({ folder }) => folder === storybook.folder)

        return { ...storybook, project: project ? summarize(project, openId) : null }
      })
    )
  }

  async function answerFolders(path: string, reviewer: Reviewer, parent: string): Promise<Response> {
    const found = await findFiles(path, reviewer, { isNew: false })

    if (isRefusal(found)) {
      return refuseWith(found)
    }

    const { paths, storybooks } = found.answer
    const withStorybook = storybooks.map(({ folder }) => folder)

    return Response.json(listFolders(paths, withStorybook, parent))
  }

  async function create(request: Request, reviewer: Reviewer): Promise<Response> {
    const { data: project } = newProjectSchema.safeParse(await request.json().catch(() => null))

    if (!project || !REPOSITORY.test(project.repository) || !isFolder(project.folder)) {
      return refuse(400, "Refracto doesn’t understand this project.")
    }

    const { organizationId, repository, folder, name, teamIds, isOpenToEveryone } = project
    const organizations = await findOrganizations(reviewer)
    const organization = organizations.find(({ id, canCreate }) => id === organizationId && canCreate)

    if (!organization) {
      return refuse(403, "You can’t create projects in this organization.")
    }

    // Without this, a project that is only for a deleted team would open for nobody.
    if (!teamIds.every((teamId) => organization.teams.some(({ id }) => id === teamId))) {
      return refuse(400, "One of these teams is gone, or you aren’t in it anymore. Reload the page.")
    }

    const access = await needRepositoryAccess(reviewer, host, { path: repository }, PURPOSE)

    if (isRefusal(access)) {
      return refuseWith(access)
    }

    if (!access.canPush) {
      return refuseWithoutPush(repository)
    }

    const place = await askHost(reviewer, (repositories) => repositories.findPlace(repository))

    if (isRefusal(place)) {
      return refuseWith(place)
    }

    const { id: repositoryId, path, canPush } = place.answer

    // By now, the same name can lead to another repository. This right comes in one answer with the ID that is saved.
    if (!canPush) {
      return refuseWithoutPush(path)
    }

    const projectId = await records.addProject(
      {
        organizationId: organizationId,
        name,
        host: host.address,
        repositoryId,
        repository: path,
        folder,
        isOpenToEveryone
      },
      teamIds
    )

    return projectId ? Response.json({ projectId }) : refuse(409, new ProjectTakenError().message)
  }

  async function answer(request: Request, reviewer: Reviewer, openId: string | null): Promise<Response | null> {
    const { pathname, searchParams } = new URL(request.url)

    if (request.method === "POST" && pathname === PROJECTS) {
      return create(request, reviewer)
    }

    if (request.method !== "GET") {
      return null
    }

    if (pathname === OPTIONS) {
      return answerOptions(reviewer)
    }

    const [, accountId] = REPOSITORIES.exec(pathname) ?? []

    if (accountId !== undefined) {
      return answerRepositories(accountId, reviewer)
    }

    const [, owner, name, part] = FILES.exec(pathname) ?? []
    const path = `${owner}/${name}`

    if (part === undefined || !REPOSITORY.test(path)) {
      return null
    }

    return part === "storybooks"
      ? answerStorybooks(path, reviewer, openId)
      : answerFolders(path, reviewer, searchParams.get("parent") ?? "")
  }

  return {
    async answer(request, reviewer, openId) {
      const answered = await attempted(answer(request, reviewer, openId))

      if (answered instanceof Error) {
        console.error("Nobody could answer for creating a project.", answered)

        return refuse(503, NOT_ANSWERING)
      }

      return answered
    }
  }
}

const refuseWithoutPush = (repository: string) =>
  refuse(403, `You need write access to ${repository} to create a project.`)

/** Two ways to write the same folder would make two projects of it. Empty means the top of the repository. */
const isFolder = (folder: string) =>
  folder === "" || folder.split("/").every((part) => part !== "" && part !== "." && part !== "..")
