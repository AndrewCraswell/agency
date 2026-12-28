import { useDocumentTitle, useNetwork } from "@mantine/hooks"
import { useParams } from "@tanstack/react-router"
import { useGetFirstRunQuery, useGetProjectSetupQuery } from "../../../shared/api/reviewApi.ts"
import { SetupHeader } from "../SetupPage/components/SetupHeader.tsx"
import { SetupProblem } from "../SetupPage/components/SetupProblem.tsx"
import { describeWorkflow } from "../SetupPage/SetupPage.utils.ts"
import { useSetupChoice } from "../SetupPage/useSetupChoice.ts"
import { FirstRunProblem } from "./components/FirstRunProblem.tsx"
import { FirstRunSkeleton } from "./components/FirstRunSkeleton.tsx"
import { FollowFirstRun } from "./components/FollowFirstRun.tsx"
import { LostTouch } from "./components/LostTouch.tsx"
import { OpenFirstPictures } from "./components/OpenFirstPictures.tsx"
import { hasOwnPage, needOf } from "./FirstRunPage.utils.ts"

const ASKS_AGAIN_MS = 5000

/** Follows a new project from its pull request to its first pictures. */
export function FirstRunPage() {
  const { projectId = "" } = useParams({ strict: false })
  const choice = useSetupChoice()
  const { online } = useNetwork()
  const setup = useGetProjectSetupQuery(projectId)

  const firstRun = useGetFirstRunQuery(projectId, { pollingInterval: ASKS_AGAIN_MS, skipPollingIfUnfocused: true })
  const project = setup.currentData
  const news = firstRun.currentData
  // The run may not know its pull request, but the setup finds the one that Refracto opened.
  const run = news && { ...news, pullRequest: news.pullRequest ?? project?.pullRequest ?? null }
  const missing = [setup, firstRun].find(({ error, currentData }) => error && !currentData)
  useDocumentTitle(`${project ? `First run of ${project.name}` : "First run"} - Refracto`)

  function handleRetry() {
    void setup.refetch()
    void firstRun.refetch()
  }

  if (missing) {
    return (
      <SetupProblem error={missing.error} isRetrying={setup.isFetching || firstRun.isFetching} onRetry={handleRetry} />
    )
  }

  if (!project || !run) {
    return <FirstRunSkeleton />
  }

  const lines = describeWorkflow(project, choice)
  const isOld = !online || firstRun.error !== undefined
  const { problem } = run

  return (
    <>
      <SetupHeader setup={project} lines={lines} need={needOf(run)} />
      {isOld && <LostTouch isOffline={!online} hasStarted={run.step !== "pullRequest"} onRetry={firstRun.refetch} />}
      {hasOwnPage(problem) ? (
        <FirstRunProblem setup={project} run={run} lines={lines} problem={problem} onRetry={firstRun.refetch} />
      ) : (
        <FollowFirstRun setup={project} run={run} lines={lines} isOld={isOld} />
      )}
      {run.runId && <OpenFirstPictures projectId={project.id} runId={run.runId} />}
    </>
  )
}
