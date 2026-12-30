import { Button } from "@fluentui/react-components"
import { DocumentSearch32Regular } from "@fluentui/react-icons"
import { useDocumentTitle } from "@mantine/hooks"
import { useParams } from "@tanstack/react-router"
import { describeError } from "../../../shared/api/describeError.ts"
import { LoadError } from "../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../shared/components/Placeholder/Placeholder.tsx"
import { usePageLink } from "../../../shared/hooks/usePageLink.ts"
import { useRun } from "../useRun.ts"
import { OpenRun } from "./components/OpenRun.tsx"

/** One run, which opens at the first screenshot that needs a decision. */
export function RunPage() {
  const { runId = "" } = useParams({ strict: false })
  const runsLink = usePageLink({ to: "/runs" })
  const { currentData: run, error, isFetching, refetch } = useRun(runId)
  useDocumentTitle(run ? `${run.title} - Refracto` : "Refracto")

  if (error && !run) {
    return describeError(error).isMissing ? (
      <Placeholder
        isPageTitle
        icon={<DocumentSearch32Regular />}
        title="This run no longer exists"
        actions={
          <Button as="a" appearance="primary" {...runsLink}>
            Back to runs
          </Button>
        }
      >
        It may have been deleted, or the link is wrong.
      </Placeholder>
    ) : (
      <LoadError subject="This run" error={error} isRetrying={isFetching} onRetry={refetch} />
    )
  }

  return <OpenRun key={runId} runId={runId} run={run} />
}
