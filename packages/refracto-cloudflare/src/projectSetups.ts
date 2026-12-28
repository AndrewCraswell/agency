import { runsIn } from "@better-apps/refracto/adapters/objectStorage"
import { projectObjects } from "@better-apps/refracto/adapters/projectObjects"
import type { ObjectStore } from "@better-apps/refracto/contracts/objectStore"
import type { Proposals } from "@better-apps/refracto/contracts/proposals"
import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import type { RepositoryList } from "@better-apps/refracto/contracts/repositoryList"
import { findStorybooks } from "@better-apps/refracto/review/findStorybooks"
import { isCapturing } from "@better-apps/refracto/review/local/describeStartedRun"
import type {
  FirstRun,
  ProjectSetup,
  ProjectUsage,
  SetupPullRequest,
  WorkflowChoice
} from "@better-apps/refracto/review/model"
import { workflowChoiceSchema } from "@better-apps/refracto/review/schemas"
import { WORKFLOW_PATH } from "@better-apps/refracto/review/workflowPath"
import { joinLines, writeWorkflow } from "@better-apps/refracto/review/writeWorkflow"
import { attempted } from "./attempted.ts"
import { isCaptureService } from "./captureService.ts"
import type { Members } from "./members.ts"
import type { OrganizationRecords, Project } from "./organizationRecords.ts"
import {
  cannotPush,
  isRefusal,
  needRepositoryAccess,
  needToken,
  NO_PROJECT,
  NOT_ANSWERING,
  notAnswering,
  refuseWith,
  type Refusal
} from "./projectAccess.ts"
import type { DoLater } from "./projectLists.ts"
import { refuse } from "./sameSite.ts"
import { readSetupRole } from "./setupRole.ts"
import type { Reviewer } from "./signIn.ts"

const SETUPS = /^\/api\/projects\/([a-z\d]{1,20})(?:\/(first-run|pull-request|setup|usage))?$/

const PURPOSE = "to set up this project"

const CAPTURE_SERVICE_CHECK = "/api/capture-service"

export interface ProjectSetupsOptions {
  /** The dashboard's own address. */
  address: string
  /** The files of all projects. */
  objects: ObjectStore
  records: Pick<OrganizationRecords, "deleteProject" | "findGrants" | "findProject">
  members: Pick<Members, "findRole">
  /** The services that keep repositories, by the name that the database has for them. */
  hosts: ReadonlyMap<string, RepositoryHost>
  /** Hears about each project that is gone. The answer doesn't wait for this. */
  onDelete(this: void, projectId: string): Promise<void>
}

/** Answers the page where a new project gets its workflow. */
export interface ProjectSetups {
  /** Returns null for every other address. */
  answer(request: Request, reviewer: Reviewer, doLater: DoLater): Promise<Response | null>
}

interface OpenProject {
  project: Project
  isAdmin: boolean
}

/** A project, and its repository as the person's own account sees it. */
interface OpenRepository {
  project: Project
  host: RepositoryHost
  repositories: RepositoryList
  proposals: Proposals
  isPrivate: boolean
  canPush: boolean
}

/** Each project has a branch of its own, so Refracto finds its pull request again. */
const branchOf = ({ id }: Project) => `refracto-setup-${id}`

export function projectSetups(options: ProjectSetupsOptions): ProjectSetups {
  const { address, objects, records, members, hosts, onDelete } = options

  /** Whoever can create projects in the organization can also set them up, if they see this one. */
  async function findProject(id: string, reviewer: Reviewer): Promise<OpenProject | Refusal> {
    const nothing: Refusal = { isGranted: false, status: 404, message: NO_PROJECT }
    const project = await records.findProject(id)

    if (!project) {
      return nothing
    }

    const role = await readSetupRole({ records, members }, project, reviewer)

    if (role === "viewer") {
      const message = "You can look at this project, but not set it up."

      return { isGranted: false, status: 403, message, reason: "viewer" }
    }

    return role ? { project, isAdmin: role === "admin" } : nothing
  }

  /** Everything from the repository is read with the person's own account, so nobody sees more of it here than there. */
  async function openRepository(id: string, reviewer: Reviewer): Promise<OpenRepository | Refusal> {
    const opened = await findProject(id, reviewer)

    if (isRefusal(opened)) {
      return opened
    }

    const { project } = opened
    const { repository: path, repositoryId } = project
    const host = hosts.get(project.host)

    if (!host) {
      return { isGranted: false, status: 404, message: NO_PROJECT }
    }

    const access = await needRepositoryAccess(reviewer, host, { path, id: repositoryId }, PURPOSE)

    if (isRefusal(access)) {
      return access
    }

    if (!access.canRead) {
      return { isGranted: false, status: 403, message: `Your ${host.name} account can’t open ${path}.` }
    }

    const found = await needToken(reviewer, host, PURPOSE)

    if (isRefusal(found)) {
      return found
    }

    const { token } = found
    const { isPrivate, canPush } = access

    return {
      project,
      host,
      repositories: host.repositories(token),
      proposals: host.proposals(token, path),
      isPrivate,
      canPush
    }
  }

  async function readSetup({ project, repositories, proposals, canPush }: OpenRepository): Promise<ProjectSetup> {
    const { id, name, repository, folder } = project

    const [{ url, mainBranch }, [workflowFile = null], pullRequest] = await Promise.all([
      repositories.findPlace(repository),
      repositories.openFiles(repository).read([WORKFLOW_PATH]),
      proposals.find(branchOf(project))
    ])

    return {
      id,
      name,
      repository,
      repositoryUrl: url,
      folder,
      mainBranch,
      dashboardUrl: `${address}/projects/${id}`,
      workflowFile,
      pullRequest,
      canPush
    }
  }

  /** The workflow is written here, so nobody can put anything else into the repository this way. */
  async function openPullRequest(opened: OpenRepository, choice: WorkflowChoice): Promise<SetupPullRequest> {
    const { project, repositories, proposals } = opened
    const setup = await readSetup(opened)
    const { name, repository, workflowFile: existing, mainBranch, dashboardUrl } = setup
    const text = joinLines(writeWorkflow({ ...setup, ...choice, existing }))

    const result = await proposals.open({
      branch: branchOf(project),
      mainBranch,
      path: WORKFLOW_PATH,
      // Otherwise, the pull request would change each line of the file.
      text: existing?.includes("\r\n") ? text.replaceAll("\n", "\r\n") : text,
      title: existing === null ? "Add Refracto" : `Add ${name} to Refracto`,
      description: `Refracto takes a picture of each story in every pull request, and shows what changed.\n\n[Open the project](${dashboardUrl})`
    })

    if (result.kind === "opened") {
      return result
    }

    if (result.kind === "branchRefused") {
      return { kind: "branchRefused" }
    }

    const owner = repository.split("/")[0]?.toLowerCase()
    const accounts = await repositories.listAccounts()

    return {
      kind: "notAllowed",
      settingsUrl: accounts.find((account) => account.name.toLowerCase() === owner)?.settingsUrl ?? null
    }
  }

  async function answerPullRequest(id: string, reviewer: Reviewer, request: Request): Promise<Response> {
    const opened = await openRepository(id, reviewer)

    if (isRefusal(opened)) {
      return refuseWith(opened)
    }

    if (!opened.canPush) {
      return refuseWith(cannotPush(opened.project.repository, "add its workflow"))
    }

    const { data: choice } = workflowChoiceSchema.safeParse(await request.json().catch(() => null))

    return choice
      ? answerWith(opened, openPullRequest(opened, choice))
      : refuse(400, "This isn’t a place where Refracto can take pictures.")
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

    return isRefusal(repository) ? refuseWith(repository) : answerWith(repository, read(repository))
  }

  async function answerWith<Answer>({ host }: OpenRepository, read: Promise<Answer>): Promise<Response> {
    const answer = await attempted(read)

    if (answer instanceof Error) {
      console.error("The repository of a new project isn't answering.", answer)

      return refuse(503, notAnswering(host.name))
    }

    return Response.json(answer)
  }

  async function answerFirstRun(id: string, reviewer: Reviewer): Promise<Response> {
    const found = await findProject(id, reviewer)

    return isRefusal(found) ? refuseWith(found) : Response.json(await readFirstRun(found.project))
  }

  async function hasRuns({ id, organizationId }: Project): Promise<boolean> {
    const runs = runsIn(projectObjects(objects, { organization: organizationId, project: id }))

    return (await runs.listVersions(1)).length > 0
  }

  /** Whoever sets up a project can undo that. Once it has runs, others lose something too. */
  async function deleteProject(id: string, reviewer: Reviewer, doLater: DoLater): Promise<Response> {
    const found = await findProject(id, reviewer)

    if (isRefusal(found)) {
      return refuseWith(found)
    }

    if (!found.isAdmin && (await hasRuns(found.project))) {
      return refuse(403, "This project has runs now, so only admins can delete it.")
    }

    await records.deleteProject(id)
    doLater(onDelete(id))

    return new Response(null, { status: 204 })
  }

  async function answer(request: Request, reviewer: Reviewer, doLater: DoLater): Promise<Response | null> {
    const { method, url } = request
    const { pathname, searchParams } = new URL(url)

    if (method === "GET" && pathname === CAPTURE_SERVICE_CHECK) {
      return Response.json({ answers: await isCaptureService(searchParams.get("address") ?? "") })
    }

    const [, id, part] = SETUPS.exec(pathname) ?? []

    if (id === undefined) {
      return null
    }

    if (method === "DELETE" && !part) {
      return deleteProject(id, reviewer, doLater)
    }

    if (method === "POST" && part === "pull-request") {
      return answerPullRequest(id, reviewer, request)
    }

    if (method !== "GET" || !part || part === "pull-request") {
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
    async answer(request, reviewer, doLater) {
      const answered = await attempted(answer(request, reviewer, doLater))

      if (answered instanceof Error) {
        console.error("Nobody could answer for a new project.", answered)

        return refuse(503, NOT_ANSWERING)
      }

      return answered
    }
  }
}
