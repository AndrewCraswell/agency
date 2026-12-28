import { useDocumentTitle } from "@mantine/hooks"
import { Navigate } from "@tanstack/react-router"
import { useGetLastStepsQuery, useGetProjectQuery } from "../../../shared/api/reviewApi.ts"
import { ProjectHeader } from "../../../shared/components/ProjectHeader/ProjectHeader.tsx"
import { ProjectMenu } from "../../../shared/components/ProjectHeader/ProjectMenu.tsx"
import { SetupProblem } from "../SetupPage/components/SetupProblem.tsx"
import { AllDone } from "./components/AllDone.tsx"
import { BACK_TO_RUNS, LastStepsSkeleton } from "./components/LastStepsSkeleton.tsx"
import { OtherStorybook } from "./components/OtherStorybook.tsx"
import { StepList } from "./components/StepList.tsx"
import { useLastStepsPageStyles } from "./LastStepsPage.styles.ts"
import { describeCheck } from "./LastStepsPage.utils.ts"

/** What makes Refracto count, once a project has its first pictures. */
export function LastStepsPage() {
  const classes = useLastStepsPageStyles()
  const project = useGetProjectQuery()

  // Someone comes back here from GitHub, where they did one of the steps.
  const {
    currentData: steps,
    error,
    isFetching,
    refetch
  } = useGetLastStepsQuery(undefined, {
    refetchOnMountOrArgChange: true
  })

  useDocumentTitle(`Last steps${project.data ? ` of ${project.data.name}` : ""} - Refracto`)

  if (error && !steps) {
    return <SetupProblem error={error} isRetrying={isFetching} onRetry={refetch} />
  }

  // The list of runs says what comes before these steps.
  if (steps === null || (steps && !steps.approval)) {
    return <Navigate replace to="/runs" />
  }

  if (project.error && !project.data) {
    return <SetupProblem error={project.error} isRetrying={project.isFetching} onRetry={project.refetch} />
  }

  if (!steps || !project.data) {
    return <LastStepsSkeleton />
  }

  const check = describeCheck(steps)

  return (
    <>
      <ProjectHeader
        back={BACK_TO_RUNS}
        name={project.data.name}
        need={check.isRequired ? "nothing" : "setup"}
        repository={{ name: steps.repository, url: steps.repositoryUrl }}
        folder={steps.folder}
        actions={<ProjectMenu />}
      />
      {check.isRequired ? (
        <AllDone name={project.data.name} />
      ) : (
        <div className={classes.page}>
          <StepList steps={steps} check={check} />
          <OtherStorybook repository={steps.repository} />
        </div>
      )}
    </>
  )
}
