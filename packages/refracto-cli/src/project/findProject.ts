import { readProjectFolder } from "@better-apps/refracto/project/processes"
import { uniqBy } from "es-toolkit"
import { z } from "zod"
import { checkAccess } from "../signIn/account.ts"
import { askAs } from "../signIn/askAs.ts"
import { readAnswer } from "../signIn/askDashboard.ts"
import type { SavedSignIn } from "../signIn/savedSignIn.ts"
import { readRemotes, type Remote } from "./readRemotes.ts"

const projectSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** Null when the whole repository is the project. */
  folder: z.string().nullable()
})

const organizationsSchema = z.array(
  z.object({
    name: z.string().nullable(),
    projects: z.array(projectSchema),
    teams: z.array(z.object({ projects: z.array(projectSchema) }))
  })
)

/** A project in the dashboard. */
export interface FoundProject extends z.infer<typeof projectSchema> {
  /** The name of its organization. */
  organization: string | null
}

/**
 * Finds the project that this folder belongs to, among those that the person can open. In a fork, that can be the one of the
 * original repository. Returns null when there is none, or when it could be several.
 */
export async function findProject(
  signIn: SavedSignIn,
  folder: string,
  timeoutMs: number
): Promise<FoundProject | null> {
  const [remotes, place] = await Promise.all([readRemotes(folder), readProjectFolder(folder)])

  for (const remote of remotes) {
    const projects = await listProjects(signIn, describeRemote(remote), timeoutMs)

    if (projects.length > 0) {
      return chooseProject(projects, place)
    }
  }

  return null
}

function describeRemote({ host, path }: Remote): URLSearchParams {
  const question = new URLSearchParams({ repository: path })

  if (host !== null) {
    question.set("host", host)
  }

  return question
}

/** Lists the projects that the person can open, and that fit the question. */
export async function listProjects(
  signIn: SavedSignIn,
  question: URLSearchParams,
  timeoutMs: number
): Promise<readonly FoundProject[]> {
  const response = await askAs(signIn, `/api/projects?${question}`, { timeoutMs })
  await checkAccess(signIn, response)
  const organizations = await readAnswer(response, organizationsSchema, signIn.address)

  const found = organizations.flatMap(({ name: organization, projects, teams }) =>
    [...projects, ...teams.flatMap((team) => team.projects)].map((project) => ({ ...project, organization }))
  )

  // A project can be in several teams.
  return uniqBy(found, ({ id }) => id)
}

/**
 * Chooses the project whose folder someone is in, or else the one below it. Returns null when that could be several, such as
 * two with the same folder at different services. `place` is the folder in the repository, and ends with a slash unless it's
 * the top.
 */
export function chooseProject<Project extends Pick<FoundProject, "folder">>(
  projects: readonly Project[],
  place: string
): Project | null {
  const startOf = ({ folder }: Project) => (folder ? `${folder}/` : "")
  const around = projects.filter((project) => place.startsWith(startOf(project)))
  const longest = Math.max(...around.map((project) => startOf(project).length))

  const candidates =
    around.length > 0
      ? around.filter((project) => startOf(project).length === longest)
      : projects.filter((project) => startOf(project).startsWith(place))

  return candidates.length === 1 ? candidates[0]! : null
}
