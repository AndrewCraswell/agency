import { Link } from "@fluentui/react-components"
import { useNavigate } from "@tanstack/react-router"
import { orderBy, uniqBy } from "es-toolkit"
import { useGetProjectsQuery } from "../../../../../shared/api/reviewApi.ts"
import { CardGrid } from "../../../../../shared/components/CardGrid/CardGrid.tsx"
import { FirstProject } from "../../../../../shared/components/FirstProject/FirstProject.tsx"
import { LoadError } from "../../../../../shared/components/LoadError/LoadError.tsx"
import { ProjectCard } from "../../../../../shared/components/ProjectCard/ProjectCard.tsx"
import { Section } from "../../../../../shared/components/Section/Section.tsx"
import { isPlainClick } from "../../../../../shared/isPlainClick.ts"
import { AccessBadge } from "./AccessBadge.tsx"
import { ProjectCardsSkeleton } from "./AccountsSkeleton.tsx"

const MOST_CARDS = 3

/** The projects with the newest runs, and what the connected account can do in each. */
export function ProjectsOnGitHub() {
  const navigate = useNavigate()
  const { data: organizations, error, isFetching, refetch } = useGetProjectsQuery("")

  if (!organizations) {
    return error ? (
      <LoadError isSmall subject="Your projects" error={error} isRetrying={isFetching} onRetry={refetch} />
    ) : (
      <ProjectCardsSkeleton />
    )
  }

  const everywhere = organizations.flatMap(({ projects, teams }) => [
    ...projects,
    ...teams.flatMap((team) => team.projects)
  ])

  // A project can be in several teams. A repository can only be on GitHub so far.
  const projects = orderBy(
    uniqBy(
      everywhere.filter(({ repository }) => repository !== null),
      ({ id }) => id
    ),
    [({ newestRun }) => newestRun?.startedAt ?? ""],
    ["desc"]
  )

  if (projects.length === 0) {
    return organizations.some(({ canCreate }) => canCreate) && <FirstProject />
  }

  return (
    <Section
      title="Your projects on GitHub"
      action={
        projects.length > MOST_CARDS && (
          <Link
            href="/projects"
            onClick={(event) => {
              if (isPlainClick(event)) {
                event.preventDefault()
                void navigate({ to: "/projects" })
              }
            }}
          >
            See all
          </Link>
        )
      }
    >
      <CardGrid minWidth={256} mostColumns={MOST_CARDS}>
        {projects.slice(0, MOST_CARDS).map((project) => (
          <ProjectCard key={project.id} project={project} badge={<AccessBadge projectId={project.id} />} />
        ))}
      </CardGrid>
    </Section>
  )
}
