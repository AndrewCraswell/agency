import { useDocumentTitle } from "@mantine/hooks"
import { Navigate, useParams } from "@tanstack/react-router"
import { useGetFirstRunQuery, useGetProjectSetupQuery } from "../../../shared/api/reviewApi.ts"
import { CapturePlaces } from "./components/CapturePlaces.tsx"
import { SetupHeader } from "./components/SetupHeader.tsx"
import { SetupProblem } from "./components/SetupProblem.tsx"
import { SetupSkeleton } from "./components/SetupSkeleton.tsx"
import { WorkflowFile } from "./components/WorkflowFile.tsx"
import { useSetupPageStyles } from "./SetupPage.styles.ts"
import { describeWorkflow } from "./SetupPage.utils.ts"
import { useSetupChoice } from "./useSetupChoice.ts"

/** Connects a new project to its repository: where the pictures are taken, and the workflow that does it. */
export function SetupPage() {
  const classes = useSetupPageStyles()
  const { projectId = "" } = useParams({ strict: false })
  const choice = useSetupChoice()
  const { currentData: setup, error, isFetching, refetch } = useGetProjectSetupQuery(projectId)
  const firstRun = useGetFirstRunQuery(projectId, { skip: choice.keepsFileOpen })
  const hasStarted = firstRun.currentData !== undefined && firstRun.currentData.step !== "pullRequest"
  useDocumentTitle(`${setup ? `Set up ${setup.name}` : "Set up a project"} - Refracto`)

  if (error && !setup) {
    return <SetupProblem error={error} isRetrying={isFetching} onRetry={refetch} />
  }

  if (hasStarted && !choice.keepsFileOpen) {
    return <Navigate replace to="/projects/setup/$projectId/first-run" params={{ projectId }} search />
  }

  if (!setup || firstRun.isLoading) {
    return <SetupSkeleton />
  }

  const lines = describeWorkflow(setup, choice)

  return (
    <>
      <SetupHeader setup={setup} lines={lines} need="setup" />
      <div className={classes.page}>
        <CapturePlaces projectId={setup.id} />
        <WorkflowFile setup={setup} lines={lines} />
      </div>
    </>
  )
}
