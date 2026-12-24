import { Button } from "@fluentui/react-components"
import { DocumentSearch32Regular } from "@fluentui/react-icons"
import { useDocumentTitle } from "@mantine/hooks"
import { useNavigate, useParams } from "@tanstack/react-router"
import { describeError } from "../../../shared/api/describeError.ts"
import { useGetRunQuery } from "../../../shared/api/reviewApi.ts"
import { LoadError } from "../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../shared/components/Placeholder/Placeholder.tsx"
import { CapturingRun } from "./components/CapturingRun.tsx"
import { Compare } from "./components/Compare/Compare.tsx"
import { FailedRun } from "./components/FailedRun.tsx"
import { Overview } from "./components/Overview/Overview.tsx"
import { RunSkeleton } from "./components/RunSkeleton.tsx"
import { UnchangedRun } from "./components/UnchangedRun.tsx"

const PROGRESS_REFRESH_MS = 3000

/** One run: everything that changed, or one change up close. */
export function RunPage() {
  const { runId = "", changeId } = useParams({ strict: false })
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

  if (!run) {
    return <RunSkeleton runId={runId} changeId={changeId} />
  }

  if (run.outcome === "capturing") {
    return <CapturingRun run={run} />
  }

  if (run.outcome === "failed") {
    return <FailedRun run={run} />
  }

  // A run without changes can still have stories that already fail on the main branch.
  if (run.changes.length === 0) {
    return <UnchangedRun run={run} />
  }

  const change = run.changes.find(({ id }) => id === changeId)

  return change ? <Compare run={run} change={change} /> : <Overview run={run} />
}
