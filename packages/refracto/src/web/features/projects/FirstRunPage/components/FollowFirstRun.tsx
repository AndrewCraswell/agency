import type { FirstRun, ProjectSetup } from "../../../../../review/model.ts"
import type { WorkflowLine } from "../../SetupPage/workflow/writeWorkflow.ts"
import { useFirstRunPageStyles } from "../FirstRunPage.styles.ts"
import { BuildProblem } from "./BuildProblem.tsx"
import { FirstRunPictures } from "./FirstRunPictures.tsx"
import { FirstRunProgress } from "./FirstRunProgress.tsx"

export interface FollowFirstRunProps {
  setup: ProjectSetup
  run: FirstRun
  lines: WorkflowLine[]
  /** Nothing new has arrived for a while. */
  isOld: boolean
}

/** The steps on one side, and what comes out of them on the other. */
export function FollowFirstRun({ setup, run, lines, isOld }: FollowFirstRunProps) {
  const classes = useFirstRunPageStyles()

  return (
    <div className={classes.page}>
      <FirstRunProgress setup={setup} run={run} lines={lines} isOld={isOld} />
      {run.problem?.kind === "storybookFailed" ? (
        <BuildProblem problem={run.problem} />
      ) : (
        <FirstRunPictures pictures={run.progress?.pictures ?? []} />
      )}
    </div>
  )
}
