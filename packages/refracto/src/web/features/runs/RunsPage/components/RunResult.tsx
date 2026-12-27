import type { RunSummary } from "../../../../../review/model.ts"
import { OutcomeBadge } from "../../../../shared/components/OutcomeBadge/OutcomeBadge.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { EMPTY_DRAFT, useDrafts } from "../../../../shared/state/drafts.ts"
import { countWithDraft, describeSize } from "../../../../shared/state/review.ts"
import { useRunResultStyles } from "./RunResult.styles.ts"

export interface RunResultProps {
  run: RunSummary
}

const QUIET_LABELS = { capturing: "Capturing", replaced: "Replaced", unchanged: "No changes" }

/** How a run is going, and below it what that doesn't say yet. Only a run that someone reviews has a badge. */
export function RunResult({ run }: RunResultProps) {
  const classes = useRunResultStyles()
  const draft = useDrafts(({ drafts }) => drafts[run.id] ?? EMPTY_DRAFT)

  if (run.outcome === "unchanged" || run.outcome === "capturing" || run.outcome === "replaced") {
    return <Quiet>{QUIET_LABELS[run.outcome]}</Quiet>
  }

  const details = describeDetails(run, countWithDraft(run, draft))

  return (
    <span className={classes.root}>
      <OutcomeBadge outcome={run.outcome} />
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

  return run.outcome === "review" && decided > 0 ? `${decided} of ${changed} reviewed` : describeSize(run)
}
