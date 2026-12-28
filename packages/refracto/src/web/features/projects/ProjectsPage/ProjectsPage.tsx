import { useDocumentTitle, useMediaQuery } from "@mantine/hooks"
import { Navigate } from "@tanstack/react-router"
import { sumBy } from "es-toolkit"
import type { OrganizationProjects } from "../../../../review/model.ts"
import { FirstProject } from "../../../shared/components/FirstProject/FirstProject.tsx"
import { LoadError } from "../../../shared/components/LoadError/LoadError.tsx"
import { NewProjectButton } from "../../../shared/components/NewProjectButton/NewProjectButton.tsx"
import { Page } from "../../../shared/components/Page/Page.tsx"
import { PHONE_QUERY } from "../../../shared/media.ts"
import { useProjectFilter } from "../components/useProjectFilter.ts"
import { NoProjects } from "./components/NoProjects.tsx"
import { ProjectList } from "./components/ProjectList.tsx"
import { ProjectsBar } from "./components/ProjectsBar.tsx"
import { ProjectsSkeleton } from "./components/ProjectsSkeleton.tsx"
import { useProjectsPageStyles } from "./ProjectsPage.styles.ts"
import { useFoundProjects } from "./useFoundProjects.ts"
import { useTeamScope } from "./useTeamScope.ts"

/** Every project that someone can open, by team, in all of their organizations. */
export function ProjectsPage() {
  const classes = useProjectsPageStyles()
  const isPhone = useMediaQuery(PHONE_QUERY, false, { getInitialValueInEffect: false })
  const { filter, onFilterChange } = useProjectFilter()
  const { organizations, found, error, isFetching, refetch } = useFoundProjects(filter)
  const teams = organizations?.flatMap((organization) => organization.teams) ?? []

  const { scope, onScopeChange } = useTeamScope({
    isInTeam: teams.some(({ isMine }) => isMine),
    isSearching: filter !== ""
  })

  useDocumentTitle("Projects - Refracto")

  const problem = error && (
    <LoadError
      subject="Your projects"
      comfort="Nothing is lost."
      error={error}
      isRetrying={isFetching}
      onRetry={refetch}
    />
  )

  if (!organizations || !found) {
    return (
      <Page title="Projects">
        {problem || (
          <div className={classes.content}>
            <ProjectsSkeleton />
          </div>
        )}
      </Page>
    )
  }

  if (organizations.length === 0) {
    return <Navigate to="/organizations/new" replace />
  }

  // With several organizations, each one is the title of its own projects.
  const organization = organizations.length === 1 ? (organizations[0]?.name ?? null) : null
  const canCreate = organizations.some((candidate) => candidate.canCreate)
  const projectCount = sumBy(organizations, countProjects)

  if (projectCount === 0) {
    return (
      <Page title="Projects" scope={organization}>
        <div className={classes.content}>
          {canCreate ? <FirstProject /> : <NoProjects organization={organization} />}
        </div>
      </Page>
    )
  }

  // One project needs no search.
  const hasBar = projectCount > 1
  const isActionInTitle = isPhone || !hasBar
  const newProject = canCreate && <NewProjectButton appearance="primary" />

  return (
    <Page title="Projects" scope={organization} actions={isActionInTitle && newProject}>
      <div className={classes.content}>
        {hasBar && (
          <ProjectsBar
            scope={teams.length > 0 ? scope : null}
            filter={filter}
            action={!isActionInTitle && newProject}
            onScopeChange={onScopeChange}
            onFilterChange={onFilterChange}
          />
        )}
        {problem || (
          <ProjectList
            organizations={found}
            scope={scope}
            filter={filter.trim()}
            onClear={() => onFilterChange("")}
            onShowAllTeams={() => onScopeChange("all")}
          />
        )}
      </div>
    </Page>
  )
}

function countProjects({ teams, projects }: OrganizationProjects): number {
  return projects.length + sumBy(teams, ({ projectCount }) => projectCount)
}
