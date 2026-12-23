import { Spinner } from "@fluentui/react-components"
import type { RunOutcome } from "../../../../review/model.ts"
import { StatusIcon, type Status } from "../StatusIcon/StatusIcon.tsx"
import { useOutcomeIconStyles } from "./OutcomeIcon.styles.ts"

export interface OutcomeIconProps {
  outcome: RunOutcome
}

const STATUSES: Record<Exclude<RunOutcome, "capturing">, Status> = {
  review: "review",
  unchanged: "passed",
  approved: "passed",
  rejected: "failed",
  failed: "error"
}

export function OutcomeIcon({ outcome }: OutcomeIconProps) {
  const classes = useOutcomeIconStyles()

  return outcome === "capturing" ? (
    <span className={classes.busy}>
      <Spinner size="extra-tiny" aria-label="Capturing" />
    </span>
  ) : (
    <StatusIcon status={STATUSES[outcome]} />
  )
}
