import type { RunSummary } from "../../../../../review/model.ts"
import { Reviewers } from "../../../../shared/components/Reviewers/Reviewers.tsx"
import { useRunReviewersStyles } from "./RunReviewers.styles.ts"

export interface RunReviewersProps {
  run: RunSummary
}

/** Who looks at a run, where there is something to look at. */
export function RunReviewers({ run }: RunReviewersProps) {
  const classes = useRunReviewersStyles()

  return (
    run.counts.changed > 0 &&
    run.outcome !== "replaced" && (
      <span className={classes.root}>
        <Reviewers run={run} />
      </span>
    )
  )
}
