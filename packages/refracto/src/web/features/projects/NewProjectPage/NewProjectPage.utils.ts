import type { CompanyTeam, ProjectStorybook } from "../../../../review/model.ts"

/** Leaves out the owner, such as "web-ui" for "contoso/web-ui". */
export function nameOfRepository(path: string): string {
  return path.split("/").at(-1) ?? path
}

/** Says where a Storybook is, also when that is the top of the repository. */
export function describeFolder(folder: string): string {
  return folder || "Top of the repository"
}

/** A folder that someone chose by hand, as if Refracto had found a Storybook there. */
export function storybookIn(folder: string, repository: string): ProjectStorybook {
  return { folder, name: nameOfRepository(folder || repository), storyFiles: null, project: null }
}

/** The teams that a new project starts with. Someone in several has to say which one it is for. */
export function firstTeams(teams: readonly CompanyTeam[]): readonly string[] {
  const own = teams.filter(({ isMine }) => isMine)

  return own.length === 1 ? own.map(({ id }) => id) : []
}

/** Says that only a project's teams can open it. More than two names wouldn't fit. */
export function describeTeamsOnly(names: readonly string[]): string {
  if (names.length === 0) {
    return "Only its teams"
  }

  return names.length > 2 ? `Only its ${names.length} teams` : `Only ${names.join(" and ")}`
}

/** The folders around another one, from the top of the repository down. */
export function pathTo(folder: string): string[] {
  const names = folder ? folder.split("/") : []

  return ["", ...names.map((_, index) => names.slice(0, index + 1).join("/"))]
}
