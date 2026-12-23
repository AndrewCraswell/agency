import { Button, Card, Subtitle2 } from "@fluentui/react-components"
import type { Change, Verdict } from "../../../../../../review/model.ts"
import { StatusIcon } from "../../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { formatNumber } from "../../../../../shared/format.ts"
import { ComponentPictures } from "../ComponentPictures.tsx"
import { useDecidedSummaryStyles } from "./DecidedSummary.styles.ts"

export interface DecidedSummaryProps {
  verdict: Verdict
  changes: readonly Change[]
  /** Whether the run has no others. */
  isEverything: boolean
  onShowAll: () => void
}

/** Many stories with the same decision in one line, with a picture for each component. */
export function DecidedSummary({ verdict, changes, isEverything, onShowAll }: DecidedSummaryProps) {
  const classes = useDecidedSummaryStyles()

  if (changes.length === 0) {
    return null
  }

  return (
    <Card focusMode="off" className={classes.card} onClick={onShowAll}>
      <span className={classes.words}>
        <StatusIcon status={verdict === "approved" ? "passed" : "failed"} />
        <Subtitle2>
          {isEverything ? "All" : formatNumber(changes.length)} {verdict}
        </Subtitle2>
      </span>
      <span className={classes.pictures}>
        <ComponentPictures changes={changes} width={76} height={54} />
      </span>
      <Button
        className={classes.button}
        onClick={(event) => {
          event.stopPropagation()
          onShowAll()
        }}
      >
        See all
      </Button>
    </Card>
  )
}
