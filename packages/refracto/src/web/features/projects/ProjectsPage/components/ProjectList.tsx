import { Button } from "@fluentui/react-components"
import { PeopleTeam48Regular } from "@fluentui/react-icons"
import { Fragment } from "react"
import type { OrganizationProjects } from "../../../../../review/model.ts"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { NothingFound } from "../../components/NothingFound.tsx"
import { ProjectGrid } from "../../components/ProjectGrid.tsx"
import type { TeamScope } from "../useTeamScope.ts"
import { OrganizationHeading } from "./OrganizationHeading.tsx"
import { TeamBlock } from "./TeamBlock.tsx"

export interface ProjectListProps {
  organizations: readonly OrganizationProjects[]
  scope: TeamScope
  filter: string
  onClear: () => void
  onShowAllTeams: () => void
}

const MOST_COLUMNS = 3

/** The teams of each organization with their projects, or only the projects where there are no teams. */
export function ProjectList({ organizations, scope, filter, onClear, onShowAllTeams }: ProjectListProps) {
  const shown = organizations
    .map((organization) => ({
      ...organization,
      teams: organization.teams.filter(({ isMine, projectCount }) => projectCount > 0 && (isMine || scope === "all"))
    }))
    .filter(({ teams, projects }) => teams.length > 0 || projects.length > 0)

  if (shown.length === 0) {
    return filter ? (
      <NothingFound filter={filter} scope="the names of projects, teams, and repositories" onClear={onClear} />
    ) : (
      <Placeholder
        icon={<PeopleTeam48Regular />}
        title="No projects in your teams yet"
        actions={<Button onClick={onShowAllTeams}>Show all teams</Button>}
      />
    )
  }

  const hasHeadings = organizations.length > 1

  return shown.map(({ id, name, teams, projects }) => (
    <Fragment key={id}>
      {hasHeadings && name && <OrganizationHeading name={name} />}
      {teams.map((team) => (
        <TeamBlock key={team.id} team={team} headingLevel={hasHeadings ? "h3" : "h2"} filter={filter} />
      ))}
      {projects.length > 0 && <ProjectGrid projects={projects} mostColumns={MOST_COLUMNS} />}
    </Fragment>
  ))
}
