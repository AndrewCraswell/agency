import { Body1, Button, Subtitle1 } from "@fluentui/react-components"
import { PeopleTeam48Regular } from "@fluentui/react-icons"
import { useDocumentTitle } from "@mantine/hooks"
import { useParams } from "@tanstack/react-router"
import { omit } from "es-toolkit"
import { plural } from "../../../../plural.ts"
import { findProjects } from "../../../../review/projects.ts"
import { describeError } from "../../../shared/api/describeError.ts"
import { useGetTeamProjectsQuery } from "../../../shared/api/reviewApi.ts"
import { AvatarStack } from "../../../shared/components/AvatarStack/AvatarStack.tsx"
import { DetailHeader } from "../../../shared/components/DetailHeader/DetailHeader.tsx"
import { LoadError } from "../../../shared/components/LoadError/LoadError.tsx"
import { NewProjectButton } from "../../../shared/components/NewProjectButton/NewProjectButton.tsx"
import { Placeholder } from "../../../shared/components/Placeholder/Placeholder.tsx"
import { CardsSkeleton } from "../../../shared/components/skeletons/CardsSkeleton.tsx"
import { usePageLink } from "../../../shared/hooks/usePageLink.ts"
import { useRecordOpened } from "../../../shared/hooks/useRecordOpened.ts"
import { NothingFound } from "../components/NothingFound.tsx"
import { CARD_WIDTH, ProjectGrid } from "../components/ProjectGrid.tsx"
import { ProjectSearch } from "../components/ProjectSearch.tsx"
import { useProjectFilter } from "../components/useProjectFilter.ts"
import { describeTeamLook } from "../describeTeamLook.ts"
import { useTeamProjectsPageStyles } from "./TeamProjectsPage.styles.ts"

const MOST_COLUMNS = 4

/** Every project of one team. */
export function TeamProjectsPage() {
  const classes = useTeamProjectsPageStyles()
  const { teamId = "" } = useParams({ strict: false })
  const projectsLink = usePageLink({ to: "/projects" })
  const { currentData: team, error, isFetching, refetch } = useGetTeamProjectsQuery(teamId)
  const { filter, onFilterChange } = useProjectFilter()
  const look = team && describeTeamLook(team)
  useRecordOpened(
    team?.name ? { kind: "teams", team: { ...omit(team, ["canCreate", "projects"]), organization: null } } : null
  )
  useDocumentTitle(look ? `${look.label} - Refracto` : "Refracto")

  if (error && !team) {
    return describeError(error).isMissing ? (
      <Placeholder
        isPageTitle
        icon={<PeopleTeam48Regular />}
        title="This team doesn’t exist"
        actions={
          <Button as="a" appearance="primary" {...projectsLink}>
            Back to projects
          </Button>
        }
      />
    ) : (
      <LoadError
        subject="This team"
        comfort="Nothing is lost."
        error={error}
        isRetrying={isFetching}
        onRetry={refetch}
      />
    )
  }

  if (!team || !look) {
    return (
      <div className={classes.content}>
        <CardsSkeleton label="Loading projects" minWidth={CARD_WIDTH} mostColumns={MOST_COLUMNS} />
      </div>
    )
  }

  const { people, repositoryCount, projects, canCreate } = team
  const shown = findProjects(projects, filter)

  return (
    <>
      <DetailHeader
        back={{ to: "/projects", label: "Back to projects" }}
        title={
          <span className={classes.heading}>
            <Subtitle1 as="h1" className={classes.name}>
              {look.label}
            </Subtitle1>
            <Body1 className={classes.count}>{plural(repositoryCount, "repository", "repositories")}</Body1>
          </span>
        }
        facts={null}
        actions={people.length > 0 && <AvatarStack people={people} size={32} />}
      />
      <div className={classes.content}>
        <div className={classes.bar}>
          <ProjectSearch filter={filter} onFilterChange={onFilterChange} />
          {canCreate && <NewProjectButton appearance="primary" />}
        </div>
        {shown.length > 0 ? (
          <ProjectGrid projects={shown} tint={look.tint} mostColumns={MOST_COLUMNS} />
        ) : (
          <NothingFound
            filter={filter}
            scope="the names of this team’s projects and repositories"
            onClear={() => onFilterChange("")}
          />
        )}
      </div>
    </>
  )
}
