import type { OrganizationTeam, ProjectStorybook } from "../../../../review/model.ts"
import { nameOfRepository } from "../../../shared/folders.ts"

/** A folder that someone chose by hand, as if Refracto had found a Storybook there. */
export function storybookIn(folder: string, repository: string): ProjectStorybook {
  return { folder, name: nameOfRepository(folder || repository), storyFiles: null, project: null }
}

/** The teams that a new project starts with. Someone in several has to say which one it is for. */
export function firstTeams(teams: readonly OrganizationTeam[]): readonly string[] {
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
