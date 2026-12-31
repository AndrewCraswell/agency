import { Button } from "@fluentui/react-components"
import { AccessibilityCheckmark48Regular, ArrowDownload20Regular } from "@fluentui/react-icons"
import { useDocumentTitle } from "@mantine/hooks"
import { plural } from "../../../../plural.ts"
import { useGetIssueSummaryQuery, useLazyGetAccessibilityQuery } from "../../../shared/api/reviewApi.ts"
import { CardGrid } from "../../../shared/components/CardGrid/CardGrid.tsx"
import { HeroGrid } from "../../../shared/components/HeroGrid/HeroGrid.tsx"
import { IssueCard } from "../../../shared/components/IssueCard/IssueCard.tsx"
import { LoadError } from "../../../shared/components/LoadError/LoadError.tsx"
import { Page } from "../../../shared/components/Page/Page.tsx"
import { Placeholder } from "../../../shared/components/Placeholder/Placeholder.tsx"
import { Section } from "../../../shared/components/Section/Section.tsx"
import { CardsSkeleton } from "../../../shared/components/skeletons/CardsSkeleton.tsx"
import { HeroSkeleton } from "../../../shared/components/skeletons/HeroSkeleton.tsx"
import { WindowedPages, PagePlaceholder } from "../../../shared/components/WindowedPages.tsx"
import { useNotify } from "../../../shared/hooks/useNotify.tsx"
import { listComponents, toCsv } from "../describeIssues.ts"
import { useAccessibilityPageStyles } from "./AccessibilityPage.styles.ts"
import { FirstProblem } from "./components/FirstProblem.tsx"
import { IssuesByComponent } from "./components/IssuesByComponent.tsx"
import { IssueTrend } from "./components/IssueTrend.tsx"
import { StoppedIssues } from "./components/StoppedIssues.tsx"
import { saveFile } from "./saveFile.ts"

const SMALL_CARDS = 4

/** What to fix on the main branch, starting with what helps the most. */
export function AccessibilityPage() {
  const classes = useAccessibilityPageStyles()
  const notify = useNotify()
  const { data, error, isFetching, refetch } = useGetIssueSummaryQuery({ from: 0, count: 1 })
  const [exportIssues] = useLazyGetAccessibilityQuery()
  useDocumentTitle("Accessibility - Refracto")

  if (error && !data) {
    return (
      <Page title="Accessibility">
        <LoadError subject="Accessibility" error={error} isRetrying={isFetching} onRetry={refetch} />
      </Page>
    )
  }

  if (!data) {
    return (
      <Page
        title="Accessibility"
        actions={
          <Button icon={<ArrowDownload20Regular />} disabledFocusable>
            Export CSV
          </Button>
        }
      >
        <div className={classes.content}>
          <Section title="Fix this first">
            <HeroSkeleton label="Loading issues" />
          </Section>
          <Section title="Fix next">
            <CardsSkeleton label="Loading more issues" count={SMALL_CARDS} />
          </Section>
        </div>
      </Page>
    )
  }

  const [first] = data.problems
  const { componentCount, issueCount } = data

  if (!first) {
    return (
      <Page title="Accessibility">
        <Placeholder icon={<AccessibilityCheckmark48Regular />} title="No open issues">
          Every story passes the axe-core checks. New issues stop a pull request before they get here.
        </Placeholder>
      </Page>
    )
  }

  return (
    <Page
      title="Accessibility"
      scope={`${plural(issueCount, "open issue")} in ${plural(componentCount, "component")}`}
      actions={
        <Button
          icon={<ArrowDownload20Regular />}
          onClick={async () => {
            const result = await exportIssues()

            if (!result.data) {
              notify({ title: "Couldn’t export issues", intent: "error" })

              return
            }

            saveFile("accessibility-issues.csv", toCsv(result.data.problems), "text/csv")
            notify({ title: "Saved as CSV" })
          }}
        >
          Export CSV
        </Button>
      }
    >
      <div className={classes.content}>
        <Section title="Fix this first">
          <HeroGrid
            aside={
              <>
                <IssueTrend weeks={data.openByWeek} />
                <StoppedIssues stopped={data.stopped} />
              </>
            }
          >
            <FirstProblem problem={first} featuredIssueIds={data.featuredIssueIds} />
          </HeroGrid>
        </Section>
        {data.problemCount > 1 && (
          <Section title="Fix next">
            <WindowedPages
              count={data.problemCount - 1}
              pageSize={16}
              estimate={(n, width) => Math.ceil(n / Math.max(1, Math.min(4, Math.floor(width / 292)))) * 304}
              render={(from, count, height) => <ProblemCards from={from + 1} count={count} height={height} />}
            />
          </Section>
        )}
        <IssuesByComponent />
      </div>
    </Page>
  )
}

function ProblemCards({ from, count, height }: { from: number; count: number; height: number }) {
  const { currentData, error, isFetching, refetch } = useGetIssueSummaryQuery({ from, count })

  if (error) {
    return <LoadError subject="These issues" error={error} isRetrying={isFetching} onRetry={refetch} />
  }

  if (!currentData) {
    return <PagePlaceholder height={height} />
  }

  const rest = currentData.problems

  return (
    <div style={{ paddingBottom: 20 }}>
      <CardGrid minWidth={272} mostColumns={SMALL_CARDS}>
        {rest.map((problem) => {
          const [issue] = problem.issues

          return (
            issue && (
              <IssueCard key={problem.id} problem={problem} issue={issue} scope={listComponents(problem).join(", ")} />
            )
          )
        })}
      </CardGrid>
    </div>
  )
}
