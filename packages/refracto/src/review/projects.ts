import { orderBy, sortBy, uniq, uniqBy } from "es-toolkit"
import type { Picture, ProjectChoice, ProjectSummary, TeamProjects } from "./model.ts"

/** What a project needs from people. Everything can only need one thing at a time, and the first in this order counts. */
export const PROJECT_NEEDS = ["review", "fix", "setup", "nothing"] as const

export type ProjectNeed = (typeof PROJECT_NEEDS)[number]

/** How many projects of a team people see before they ask for all of them. */
const MOST_AT_FIRST = 3

const MOST_TEAM_PICTURES = 4

export function findNeed({ waiting, newestRun }: Pick<ProjectSummary, "newestRun" | "waiting">): ProjectNeed {
  if (waiting) {
    return "review"
  }

  if (!newestRun) {
    return "setup"
  }

  return newestRun.outcome === "rejected" ? "fix" : "nothing"
}

/** What needs someone comes first, and then what ran last. */
export function sortProjects(projects: readonly ProjectSummary[]): ProjectSummary[] {
  return orderBy(
    projects,
    [(project) => PROJECT_NEEDS.indexOf(findNeed(project)), ({ newestRun }) => newestRun?.startedAt ?? ""],
    ["asc", "desc"]
  )
}

/** Keeps the projects with this text in their name or in the name of their repository. */
export function findProjects(projects: readonly ProjectSummary[], text: string): ProjectSummary[] {
  return projects.filter(({ name, repository }) => isNamed(name, text) || isNamed(repository, text))
}

export function countRepositories(projects: readonly ProjectSummary[]): number {
  return uniq(projects.flatMap(({ repository }) => repository ?? [])).length
}

/** What is known about a team before anyone looks for its projects. */
export type Team = Omit<TeamProjects, "projectCount" | "projects" | "repositoryCount">

export interface TeamOptions {
  /** Also finds the team by its own name. Then all of its projects match. */
  text?: string
  showsAll?: boolean
}

/** Puts a team together from everything that the person can open in it. */
export function describeTeam(
  team: Team,
  projects: readonly ProjectSummary[],
  { text = "", showsAll = false }: TeamOptions = {}
): TeamProjects {
  const found = sortProjects(isNamed(team.name, text) ? projects : findProjects(projects, text))

  return {
    ...team,
    repositoryCount: countRepositories(projects),
    projectCount: found.length,
    projects: showsAll ? found : found.slice(0, MOST_AT_FIRST)
  }
}

export function describeChoice({ id, name, repository, folder, pictures }: ProjectSummary): ProjectChoice {
  return { id, name, repository, folder, picture: pictures[0] ?? null }
}

/** For a team. The clearest picture of each project comes before the second one of any. */
export function pickPictures(projects: readonly ProjectSummary[]): Picture[] {
  const ranked = sortBy(
    projects.flatMap(({ pictures }) => pictures.map((picture, rank) => ({ picture, rank }))),
    [({ rank }) => rank]
  )

  return uniqBy(
    ranked.map(({ picture }) => picture),
    ({ url }) => url
  ).slice(0, MOST_TEAM_PICTURES)
}

/** Whether a name has this text. Every name has an empty one. */
export function isNamed(name: string | null, text: string): boolean {
  return (name ?? "").toLowerCase().includes(text.trim().toLowerCase())
}
