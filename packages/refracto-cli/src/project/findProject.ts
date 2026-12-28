import { readProjectFolder } from "@better-apps/refracto/project/processes"
import { sortBy, uniqBy } from "es-toolkit"
import { z } from "zod"
import { askDashboard, readAnswer } from "../signIn/askDashboard.ts"
import type { SavedSignIn } from "../signIn/savedSignIn.ts"
import { readRemotes, type Remote } from "./readRemotes.ts"

const projectSchema = z.object({
  id: z.string(),
  name: z.string(),
  repository: z.string().nullable(),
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
    const projects = await listProjects(signIn, remote, timeoutMs)

    if (projects.length > 0) {
      return chooseProject(projects, place)
    }
  }

  return null
}

async function listProjects(
  { address, token }: SavedSignIn,
  { host, path }: Remote,
  timeoutMs: number
): Promise<readonly FoundProject[]> {
  const question = new URLSearchParams({ repository: path })

  if (host !== null) {
    question.set("host", host)
  }

  const response = await askDashboard(address, `/api/projects?${question}`, { token, timeoutMs })
  const organizations = await readAnswer(response, organizationsSchema, address)

  const found = organizations.flatMap(({ name: organization, projects, teams }) =>
    [...projects, ...teams.flatMap((team) => team.projects)].map((project) => ({ ...project, organization }))
  )

  // A dashboard that doesn't know this question answers with every project.
  const inRepository = found.filter(({ repository }) => repository?.toLowerCase() === path.toLowerCase())

  // A project can be in several teams.
  return uniqBy(inRepository, ({ id }) => id)
}

/**
 * Chooses the project whose folder someone is in. Above all of them, only a single one is clear. `place` is the folder in the
 * repository, and ends with a slash unless it's the top.
 */
export function chooseProject<Project extends Pick<FoundProject, "folder">>(
  projects: readonly Project[],
  place: string
): Project | null {
  const startOf = ({ folder }: Project) => (folder ? `${folder}/` : "")
  const around = projects.filter((project) => place.startsWith(startOf(project)))
  const [closest] = sortBy(around, [(project) => -startOf(project).length])
  const below = projects.filter((project) => startOf(project).startsWith(place))

  return closest ?? (below.length === 1 ? below[0]! : null)
}
