import { useDocumentTitle, useMediaQuery } from "@mantine/hooks"
import { useGetProjectsQuery } from "../../../shared/api/reviewApi.ts"
import { LoadError } from "../../../shared/components/LoadError/LoadError.tsx"
import { Page } from "../../../shared/components/Page/Page.tsx"
import { PHONE_QUERY } from "../../../shared/media.ts"
import { FirstProject } from "./components/FirstProject.tsx"
import { NewProjectButton } from "./components/NewProjectButton.tsx"
import { NoProjects } from "./components/NoProjects.tsx"
import { ProjectList } from "./components/ProjectList.tsx"
import { ProjectsSkeleton } from "./components/ProjectsSkeleton.tsx"
import { useProjectsPageStyles } from "./ProjectsPage.styles.ts"

/** Every project that someone can open, in all of their companies. */
export function ProjectsPage() {
  const classes = useProjectsPageStyles()
  const isPhone = useMediaQuery(PHONE_QUERY, false, { getInitialValueInEffect: false })
  const { data: companies, error, isFetching, refetch } = useGetProjectsQuery()
  useDocumentTitle("Projects - Refracto")

  if (!companies) {
    return (
      <Page title="Projects">
        {error ? (
          <LoadError
            subject="Your projects"
            comfort="Nothing is lost."
            error={error}
            isRetrying={isFetching}
            onRetry={refetch}
          />
        ) : (
          <div className={classes.content}>
            <ProjectsSkeleton />
          </div>
        )}
      </Page>
    )
  }

  // With several companies, each one is the title of its own projects.
  const company = companies.length === 1 ? (companies[0]?.name ?? null) : null
  const canCreate = companies.some((candidate) => candidate.canCreate)
  const isEmpty = companies.every(({ projects }) => projects.length === 0)
  const newProject = canCreate && !isEmpty && <NewProjectButton appearance="primary" />

  return (
    <Page title="Projects" scope={company} actions={isPhone && newProject}>
      <div className={classes.content}>
        {!isEmpty && <ProjectList companies={companies} action={!isPhone && newProject} />}
        {isEmpty && (canCreate ? <FirstProject /> : <NoProjects company={company} />)}
      </div>
    </Page>
  )
}
