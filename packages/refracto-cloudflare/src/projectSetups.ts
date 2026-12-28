import { runsIn } from "@better-apps/refracto/adapters/objectStorage"
import { projectObjects } from "@better-apps/refracto/adapters/projectObjects"
import type { ObjectStore } from "@better-apps/refracto/contracts/objectStore"
import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import type { RepositoryList } from "@better-apps/refracto/contracts/repositoryList"
import { findStorybooks } from "@better-apps/refracto/review/findStorybooks"
import { isCapturing } from "@better-apps/refracto/review/local/describeStartedRun"
import type { FirstRun, ProjectSetup, ProjectUsage } from "@better-apps/refracto/review/model"
import { WORKFLOW_PATH } from "@better-apps/refracto/review/workflowPath"
import { attempted } from "./attempted.ts"
import { isCaptureService } from "./captureService.ts"
import type { CompanyRecords, Project } from "./companyRecords.ts"
import type { Members } from "./members.ts"
import { needRepositoryAccess, NO_PROJECT, NOT_ANSWERING, notAnswering, type Refusal } from "./projectAccess.ts"
import { decideSetupRole } from "./role.ts"
import { refuse } from "./sameSite.ts"
import type { Reviewer } from "./signIn.ts"

const SETUPS = /^\/api\/projects\/([a-z\d]{1,20})(?:\/(first-run|setup|usage))?$/

const CAPTURE_SERVICE_CHECK = "/api/capture-service"

export interface ProjectSetupsOptions {
  /** The dashboard's own address. */
  address: string
  /** The files of all projects. */
  objects: ObjectStore
  records: Pick<CompanyRecords, "deleteProject" | "findGrants" | "findProject">
  members: Pick<Members, "findRole">
  /** The services that keep repositories, by the name that the database has for them. */
  hosts: ReadonlyMap<string, RepositoryHost>
}

/** Answers the page where a new project gets its workflow. */
export interface ProjectSetups {
  /** Returns null for every other address. */
  answer(request: Request, reviewer: Reviewer): Promise<Response | null>
}

/** A project, and its repository as the person's own account sees it. */
interface OpenRepository {
  project: Project
  host: RepositoryHost
  repositories: RepositoryList
  isPrivate: boolean
}

const isRefusal = <Found extends object>(found: Found | Refusal): found is Refusal => "isGranted" in found

const refuseWith = ({ status, message, reason }: Refusal) => refuse(status, message, reason)

export function projectSetups({ address, objects, records, members, hosts }: ProjectSetupsOptions): ProjectSetups {
  /** Whoever can create projects in the company can also set them up, if they see this one. */
  async function findProject(id: string, reviewer: Reviewer): Promise<Project | Refusal> {
    const nothing: Refusal = { isGranted: false, status: 404, message: NO_PROJECT }
    const project = await records.findProject(id)

    if (!project) {
      return nothing
    }

    const [grants, companyRole] = await Promise.all([
      records.findGrants(id, reviewer),
      members.findRole(reviewer.id, project.workosOrganizationId)
    ])

    const role = grants && decideSetupRole(companyRole === "inactive" ? null : companyRole, grants)

    if (role === "viewer") {
      const message = "You can look at this project, but not set it up."

      return { isGranted: false, status: 403, message, reason: "viewer" }
    }

    return role ? project : nothing
  }

  /** Everything from the repository is read with the person's own account, so nobody sees more of it here than there. */
  async function openRepository(id: string, reviewer: Reviewer): Promise<OpenRepository | Refusal> {
    const project = await findProject(id, reviewer)

    if (isRefusal(project)) {
      return project
    }

    const { repository: path, repositoryId } = project
    const host = hosts.get(project.host)

    if (!host) {
      return { isGranted: false, status: 404, message: NO_PROJECT }
    }

    const access = await needRepositoryAccess(reviewer, host, { path, id: repositoryId }, "to set up this project")

    if (isRefusal(access)) {
      return access
    }

    const token = await reviewer.accounts.get(host.address)?.findToken()

    if (!access.canRead || !token) {
      return { isGranted: false, status: 403, message: `Your ${host.name} account can’t open ${path}.` }
    }

    return { project, host, repositories: host.repositories(token), isPrivate: access.isPrivate }
  }

  async function readSetup({ project, repositories }: OpenRepository): Promise<ProjectSetup> {
    const { id, name, repository, folder } = project

    const [{ url, mainBranch }, [workflowFile = null]] = await Promise.all([
      repositories.findPlace(repository),
      repositories.openFiles(repository).read([WORKFLOW_PATH])
    ])

    return {
      id,
      name,
      repository,
      repositoryUrl: url,
      folder,
      mainBranch,
      dashboardUrl: `${address}/projects/${id}`,
      workflowFile
    }
  }

  /** CI saves a run once its Storybook is built, and again with its results. Nothing else about it is known here yet. */
  async function readFirstRun({ id, organizationId }: Project): Promise<FirstRun> {
    const runs = runsIn(projectObjects(objects, { organization: organizationId, project: id }))
    const [finished, started] = await Promise.all([runs.loadRun(), runs.started?.list(1)])
    const [newest] = started ?? []
    const step = newest ? "pictures" : "pullRequest"

    return {
      step: finished ? null : step,
      runId: finished?.id ?? null,
      pullRequest: null,
      buildSeconds: null,
      componentCount: null,
      progress: null,
      storybookUrl: null,
      problem: finished || !newest || isCapturing(newest) ? null : { kind: "stopped" }
    }
  }

  async function readUsage({ project, repositories, isPrivate }: OpenRepository): Promise<ProjectUsage> {
    const { repository, folder, name } = project

    const [pushes, storybooks] = await Promise.all([
      repositories.countPushes(repository),
      findStorybooks(repositories.openFiles(repository), name)
    ])

    const storyFiles = storybooks.find((storybook) => storybook.folder === folder)?.storyFiles ?? null

    return { pushes, storyFiles, isPublic: !isPrivate }
  }

  async function answerFromRepository<Answer>(
    id: string,
    reviewer: Reviewer,
    read: (repository: OpenRepository) => Promise<Answer>
  ): Promise<Response> {
    const repository = await openRepository(id, reviewer)

    if (isRefusal(repository)) {
      return refuseWith(repository)
    }

    const answer = await attempted(read(repository))

    if (answer instanceof Error) {
      console.error("Nobody could read the repository of a new project.", answer)

      return refuse(503, notAnswering(repository.host.name))
    }

    return Response.json(answer)
  }

  async function answerFirstRun(id: string, reviewer: Reviewer): Promise<Response> {
    const project = await findProject(id, reviewer)

    return isRefusal(project) ? refuseWith(project) : Response.json(await readFirstRun(project))
  }

  /** Only before its first run. After that, its pictures and runs would stay in the storage without a project. */
  async function deleteProject(id: string, reviewer: Reviewer): Promise<Response> {
    const project = await findProject(id, reviewer)

    if (isRefusal(project)) {
      return refuseWith(project)
    }

    const files = projectObjects(objects, { organization: project.organizationId, project: id })
    const runs = await runsIn(files).listVersions(1)

    if (runs.length > 0) {
      return refuse(409, "This project has runs now, so it can’t be deleted here.")
    }

    await records.deleteProject(id)

    return new Response(null, { status: 204 })
  }

  async function answer({ method, url }: Request, reviewer: Reviewer): Promise<Response | null> {
    const { pathname, searchParams } = new URL(url)

    if (method === "GET" && pathname === CAPTURE_SERVICE_CHECK) {
      return Response.json({ answers: await isCaptureService(searchParams.get("address") ?? "") })
    }

    const [, id, part] = SETUPS.exec(pathname) ?? []

    if (id === undefined) {
      return null
    }

    if (method === "DELETE" && !part) {
      return deleteProject(id, reviewer)
    }

    if (method !== "GET" || !part) {
      return null
    }

    if (part === "first-run") {
      return answerFirstRun(id, reviewer)
    }

    return part === "setup"
      ? answerFromRepository(id, reviewer, readSetup)
      : answerFromRepository(id, reviewer, readUsage)
  }

  return {
    async answer(request, reviewer) {
      const answered = await attempted(answer(request, reviewer))

      if (answered instanceof Error) {
        console.error("Nobody could answer for a new project.", answered)

        return refuse(503, NOT_ANSWERING)
      }

      return answered
    }
  }
}
