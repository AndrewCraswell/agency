import { Body1, mergeClasses } from "@fluentui/react-components"
import type { RunSummary } from "../../../../../review/model.ts"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { EMPTY_DRAFT, useDrafts } from "../../../../shared/state/drafts.ts"
import { countWithDraft, describeSize } from "../../../../shared/state/review.ts"
import { useRunResultStyles } from "./RunResult.styles.ts"

export interface RunResultProps {
  run: RunSummary
}

/** How a run is going, at a glance: approved, rejected, and still open. */
export function RunResult({ run }: RunResultProps) {
  const classes = useRunResultStyles()
  const draft = useDrafts(({ drafts }) => drafts[run.id] ?? EMPTY_DRAFT)
  const { changed, approved, rejected } = countWithDraft(run, draft)

  if (changed === 0) {
    return <Quiet>{run.note ?? (run.outcome === "capturing" ? "Taking pictures" : "Same as before")}</Quiet>
  }

  const parts = [
    { name: "approved", size: approved, className: classes.approved },
    { name: "rejected", size: rejected, className: classes.rejected },
    { name: "open", size: changed - approved - rejected, className: classes.open }
  ]

  return (
    <span className={classes.root}>
      <Body1>{describeSize(run)}</Body1>
      <span data-custom="result bar" aria-hidden className={classes.bar}>
        {parts
          .filter(({ size }) => size > 0)
          .map(({ name, size, className }) => (
            <span key={name} className={mergeClasses(classes.part, className)} style={{ flexGrow: size }} />
          ))}
      </span>
    </span>
  )
}
