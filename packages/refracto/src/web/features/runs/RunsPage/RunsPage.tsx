import { useDocumentTitle } from "@mantine/hooks"
import { plural } from "../../../../plural.ts"
import { useGetProjectQuery, useGetRunsQuery } from "../../../shared/api/reviewApi.ts"
import { LoadError } from "../../../shared/components/LoadError/LoadError.tsx"
import { Page } from "../../../shared/components/Page/Page.tsx"
import { Section } from "../../../shared/components/Section/Section.tsx"
import { HeroSkeleton } from "../../../shared/components/skeletons/HeroSkeleton.tsx"
import { RowsSkeleton } from "../../../shared/components/skeletons/RowsSkeleton.tsx"
import { AllRuns } from "./components/AllRuns.tsx"
import { FinishSetup } from "./components/FinishSetup.tsx"
import { FirstRun } from "./components/FirstRun.tsx"
import { StartRunDialog } from "./components/StartRunDialog.tsx"
import { WaitingForYou } from "./components/WaitingForYou.tsx"
import { useRunsPageStyles } from "./RunsPage.styles.ts"

/** Where people start: the review to do next, then every run. */
export function RunsPage() {
  const classes = useRunsPageStyles()
  const { data: project } = useGetProjectQuery()
  const { data: runs, error, isFetching, refetch } = useGetRunsQuery()
  useDocumentTitle("Runs - Refracto")

  if (error && !runs) {
    return (
      <Page title="Runs">
        <LoadError subject="Your runs" error={error} isRetrying={isFetching} onRetry={refetch} />
      </Page>
    )
  }

  if (runs?.length === 0) {
    return (
      <Page title="Runs">
        <FirstRun />
      </Page>
    )
  }

  return (
    <Page
      title="Runs"
      scope={project && `${project.name}, ${plural(project.storyCount, "story", "stories")}`}
      actions={<StartRunDialog runs={runs ?? []} />}
    >
      <div className={classes.content}>
        {runs ? (
          <>
            <FinishSetup runs={runs} />
            <WaitingForYou runs={runs} />
            <AllRuns runs={runs} />
          </>
        ) : (
          <>
            <Section title="Waiting for you">
              <HeroSkeleton label="Loading reviews" />
            </Section>
            <Section title="All runs">
              <RowsSkeleton label="Loading runs" count={4} />
            </Section>
          </>
        )}
      </div>
    </Page>
  )
}
