import { Button } from "@fluentui/react-components"
import { DocumentSearch32Regular } from "@fluentui/react-icons"
import { useDocumentTitle } from "@mantine/hooks"
import { useNavigate, useParams } from "@tanstack/react-router"
import { describeError } from "../../../shared/api/describeError.ts"
import { useGetRunQuery } from "../../../shared/api/reviewApi.ts"
import { LoadError } from "../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../shared/components/Placeholder/Placeholder.tsx"
import { OpenRun } from "./components/OpenRun.tsx"

const PROGRESS_REFRESH_MS = 3000

/** One run, which opens at the first screenshot that needs a decision. */
export function RunPage() {
  const { runId = "" } = useParams({ strict: false })
  const navigate = useNavigate()
  const { currentData: run, error, isFetching, refetch } = useGetRunQuery(runId)
  const isBusy = run?.outcome === "capturing" || run?.storybook.state === "uploading"
  useGetRunQuery(runId, { pollingInterval: isBusy ? PROGRESS_REFRESH_MS : 0, skip: !isBusy })
  useDocumentTitle(run ? `${run.title} - Refracto` : "Refracto")

  if (error && !run) {
    return describeError(error).isMissing ? (
      <Placeholder
        isPageTitle
        icon={<DocumentSearch32Regular />}
        title="This run doesn’t exist"
        actions={
          <Button appearance="primary" onClick={() => navigate({ to: "/runs" })}>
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
