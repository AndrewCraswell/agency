import type { OrganizationProjects, ProjectSummary, TeamDetails } from "../../../review/model.ts"

/**
 * Gives every project that a page shows its newest state. Each one keeps its place until the next visit, so that no card
 * moves away while someone is about to click it.
 */
export function updateOrganizations(
  shown: readonly OrganizationProjects[],
  checked: readonly OrganizationProjects[]
): OrganizationProjects[] {
  const update = updateWith(
    checked.flatMap(({ projects, teams }) => [...projects, ...teams.flatMap((team) => team.projects)])
  )

  return shown.map((organization) => ({
    ...organization,
    teams: organization.teams.map((team) => ({ ...team, projects: update(team.projects) })),
    projects: update(organization.projects)
  }))
}

/** The same for the page of one team. */
export function updateTeam(shown: TeamDetails, checked: TeamDetails): TeamDetails {
  return { ...shown, projects: updateWith(checked.projects)(shown.projects) }
}

function updateWith(checked: readonly ProjectSummary[]) {
  const newest = new Map(checked.map((project) => [project.id, project]))

  return (projects: readonly ProjectSummary[]) => projects.map((project) => newest.get(project.id) ?? project)
}
