import { Button } from "@fluentui/react-components"
import { AccessibilityCheckmark48Regular } from "@fluentui/react-icons"
import { useDocumentTitle } from "@mantine/hooks"
import { useParams } from "@tanstack/react-router"
import { parseAsString, useQueryState } from "nuqs"
import { useGetAccessibilityQuery } from "../../../shared/api/reviewApi.ts"
import { LoadError } from "../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../shared/components/Placeholder/Placeholder.tsx"
import { CardsSkeleton } from "../../../shared/components/skeletons/CardsSkeleton.tsx"
import { usePageLink } from "../../../shared/hooks/usePageLink.ts"
import { IssueWorkspace } from "./components/IssueWorkspace.tsx"
import { useProblemPageStyles } from "./ProblemPage.styles.ts"

/** One problem, everywhere it shows up, with how to fix it. */
export function ProblemPage() {
  const classes = useProblemPageStyles()
  const { problemId = "" } = useParams({ strict: false })
  const accessibilityLink = usePageLink({ to: "/accessibility" })
  const [issueId] = useQueryState("issue", parseAsString)
  const { data, error, isFetching, refetch } = useGetAccessibilityQuery()
  const problem = data?.problems.find(({ id }) => id === problemId)
  const issue = problem?.issues.find(({ id }) => id === issueId) ?? problem?.issues[0]
  useDocumentTitle(problem ? `${problem.title} - Refracto` : "Refracto")

  if (error && !data) {
    return <LoadError subject="This issue" error={error} isRetrying={isFetching} onRetry={refetch} />
  }

  if (!data) {
    return (
      <div className={classes.loading}>
        <CardsSkeleton label="Loading the issue" />
      </div>
    )
  }

  if (!problem || !issue) {
    return (
      <Placeholder
        isPageTitle
        icon={<AccessibilityCheckmark48Regular />}
        title="This issue isn’t open any more"
        actions={
          <Button as="a" appearance="primary" {...accessibilityLink}>
            Back to accessibility
          </Button>
        }
      />
    )
  }

  return <IssueWorkspace problems={data.problems} problem={problem} issue={issue} />
}
