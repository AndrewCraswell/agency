import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import type { ProjectDetails } from "@better-apps/refracto/review/model"
import { remainingFeatures } from "@better-apps/refracto/review/notImplemented"
import { projectChangeSchema } from "@better-apps/refracto/review/schemas"
import { attempted } from "./attempted.ts"
import type { Members } from "./members.ts"
import type { OrganizationRecords, Project } from "./organizationRecords.ts"
import { NO_PROJECT, NOT_ANSWERING, readRepositoryAccess } from "./projectAccess.ts"
import { refuse } from "./sameSite.ts"
import { readSetupRole } from "./setupRole.ts"
import type { Reviewer } from "./signIn.ts"

const DETAILS = "/api/project/details"
const PROJECT = "/api/project"

export interface ProjectDetailsOptions {
  records: Pick<OrganizationRecords, "findGrants" | "findProject" | "listAudience" | "updateProject">
  members: Pick<Members, "findRole">
  /** The services that keep repositories, by the name that the database has for them. */
  hosts: ReadonlyMap<string, Pick<RepositoryHost, "address" | "readAccess">>
  /** Hears about each change, so that nothing goes on with the old name. */
  onChange(this: void, projectId: string): void
}

/** Answers for the settings of a project: what it is called, where it is, and who can open it. */
export interface ProjectDetailsPages {
  /** Returns null for every other address. */
  answer(request: Request, reviewer: Reviewer, projectId: string): Promise<Response | null>
}

export function projectDetails({ records, members, hosts, onChange }: ProjectDetailsOptions): ProjectDetailsPages {
  /** When nobody can tell, it counts as private, so that nobody opens a private one to everyone by accident. */
  async function isPrivate({ host: address, repository: path, repositoryId: id }: Project, reviewer: Reviewer) {
    const host = hosts.get(address)
    const access = host && (await readRepositoryAccess(reviewer, host, { path, id }))

    return !(access instanceof Object && access.canRead && !access.isPrivate)
  }

  async function readDetails(project: Project, reviewer: Reviewer, canChange: boolean): Promise<ProjectDetails> {
    const [teams, isFromPrivate] = await Promise.all([
      records.listAudience(project, reviewer.id),
      isPrivate(project, reviewer)
    ])

    const own = teams.filter(({ hasProject }) => hasProject)
    // The name of another team could tell about a project that someone shouldn't know.
    const visible = canChange ? teams : own

    return {
      id: project.id,
      name: project.name,
      repository: project.repository,
      isPrivate: isFromPrivate,
      folder: project.folder,
      organization: {
        name: project.organizationName,
        teams: visible.map(({ id, name, isMine }) => ({ id, name, isMine }))
      },
      teamIds: own.map(({ id }) => id),
      isOpenToEveryone: project.isOpenToEveryone,
      canChange
    }
  }

  async function change(project: Project, request: Request): Promise<Response> {
    const { data } = projectChangeSchema.safeParse(await request.json().catch(() => null))

    if (!data) {
      return refuse(400, "Refracto doesn’t understand this change.")
    }

    if (data.folder !== undefined) {
      return Response.json({ message: remainingFeatures.projectFolder, feature: "projectFolder" }, { status: 501 })
    }

    await records.updateProject(project.id, data)
    onChange(project.id)

    return Response.json({})
  }

  async function answerFor(projectId: string, request: Request, reviewer: Reviewer): Promise<Response> {
    const project = await records.findProject(projectId)
    const role = project && (await readSetupRole({ records, members }, project, reviewer))

    if (!role) {
      return refuse(404, NO_PROJECT)
    }

    const isAdmin = role === "admin"

    if (request.method === "GET") {
      return Response.json(await readDetails(project, reviewer, isAdmin))
    }

    return isAdmin ? change(project, request) : refuse(403, "Only admins can change a project.")
  }

  return {
    async answer(request, reviewer, projectId) {
      const { pathname } = new URL(request.url)
      const isAsking = request.method === "GET" && pathname === DETAILS
      const isChanging = request.method === "PATCH" && pathname === PROJECT

      if (!isAsking && !isChanging) {
        return null
      }

      const answer = await attempted(answerFor(projectId, request, reviewer))

      if (answer instanceof Error) {
        console.error("Nobody could read or change the details of a project.", answer)

        return refuse(503, NOT_ANSWERING)
      }

      return answer
    }
  }
}
