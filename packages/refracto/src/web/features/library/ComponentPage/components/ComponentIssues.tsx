import { Checkmark48Regular } from "@fluentui/react-icons"
import type { ComponentDetails } from "../../../../../review/model.ts"
import { useGetAccessibilityQuery } from "../../../../shared/api/reviewApi.ts"
import { CardGrid } from "../../../../shared/components/CardGrid/CardGrid.tsx"
import { IssueCard } from "../../../../shared/components/IssueCard/IssueCard.tsx"
import { LoadError } from "../../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { CardsSkeleton } from "../../../../shared/components/skeletons/CardsSkeleton.tsx"
import { useComponentIssuesStyles } from "./ComponentIssues.styles.ts"

export interface ComponentIssuesProps {
  component: ComponentDetails
}

/** The open issues of one component, worst first. */
export function ComponentIssues({ component }: ComponentIssuesProps) {
  const classes = useComponentIssuesStyles()
  const { data, error, isFetching, refetch } = useGetAccessibilityQuery()

  if (component.issueCount === 0) {
    return (
      <Placeholder icon={<Checkmark48Regular />} title="No open issues">
        Every story passes the axe-core checks.
      </Placeholder>
    )
  }

  if (error && !data) {
    return <LoadError subject="Its issues" error={error} isRetrying={isFetching} onRetry={refetch} />
  }

  return (
    <div className={classes.content}>
      {data ? (
        <CardGrid minWidth={300} maxWidth={380}>
          {data.problems.flatMap((problem) =>
            problem.issues
              .filter((issue) => issue.component.id === component.id)
              .map((issue) => (
                <IssueCard key={`${problem.id} ${issue.id}`} problem={problem} issue={issue} scope={issue.story} />
              ))
          )}
        </CardGrid>
      ) : (
        <CardsSkeleton label="Loading issues" count={component.issueCount} />
      )}
    </div>
  )
}
