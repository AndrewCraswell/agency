import type { RunSummary } from "../../../../../review/model.ts"
import { OutcomeBadge } from "../../../../shared/components/OutcomeBadge/OutcomeBadge.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { EMPTY_DRAFT, useDrafts } from "../../../../shared/state/drafts.ts"
import { countWithDraft } from "../../../../shared/state/review.ts"
import { useRunStatusStyles } from "./RunStatus.styles.ts"

export interface RunStatusProps {
  run: RunSummary
}

/** How a run is going, and below it what that doesn't say yet. */
export function RunStatus({ run }: RunStatusProps) {
  const classes = useRunStatusStyles()
  const draft = useDrafts(({ drafts }) => drafts[run.id] ?? EMPTY_DRAFT)
  const details = describeDetails(run, countWithDraft(run, draft))

  return (
    <span className={classes.root}>
      <OutcomeBadge outcome={run.outcome} hasSpinner={false} />
      {details && (
        <Quiet isSmall isTruncated className={classes.details}>
          {details}
        </Quiet>
      )}
    </span>
  )
}

function describeDetails(run: RunSummary, { changed, approved, rejected }: RunSummary["counts"]): string | null {
  if (run.outcome === "failed") {
    return run.note
  }

  if (run.outcome === "rejected" && rejected > 0) {
    return `${rejected} of ${changed} rejected`
  }

  const decided = approved + rejected

  return run.outcome === "review" && decided > 0 ? `${decided} of ${changed} reviewed` : null
}
