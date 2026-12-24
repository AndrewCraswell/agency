import { Body1Strong, Button } from "@fluentui/react-components"
import {
  Checkmark20Filled,
  Dismiss20Regular,
  DismissCircle20Regular,
  WeatherSnowflake20Regular
} from "@fluentui/react-icons"
import type { Change, RunDetails, Verdict } from "../../../../../../review/model.ts"
import { BarDivider } from "../../../../../shared/components/FloatingBar/BarDivider.tsx"
import { FloatingBar } from "../../../../../shared/components/FloatingBar/FloatingBar.tsx"
import { Hint } from "../../../../../shared/components/Hint/Hint.tsx"
import { useSelectionBarStyles } from "./SelectionBar.styles.ts"

export interface SelectionBarProps {
  changes: readonly Change[]
  unit: RunDetails["unit"]
  canReject: boolean
  canApprove: boolean
  onDecide: (verdict: Verdict) => void
  onClear: () => void
  onMarkFlaky: () => void
}

/** What people can do with everything they selected at once. */
export function SelectionBar(props: SelectionBarProps) {
  const { changes, unit, canReject, canApprove, onDecide, onClear, onMarkFlaky } = props
  const classes = useSelectionBarStyles()
  const canBeFlaky = unit === "story" && changes.every(({ status }) => status !== "new")

  return (
    <FloatingBar label="Selection" bottom={24}>
      <Body1Strong className={classes.count}>{changes.length} selected</Body1Strong>
      <Hint label="Clear selection">
        <Button appearance="subtle" size="large" icon={<Dismiss20Regular />} onClick={onClear} />
      </Hint>
      <BarDivider />
      {canBeFlaky && (
        <Hint label="Mark as flaky">
          <Button appearance="subtle" size="large" icon={<WeatherSnowflake20Regular />} onClick={onMarkFlaky}>
            Flaky
          </Button>
        </Hint>
      )}
      <Button
        appearance="subtle"
        size="large"
        icon={<DismissCircle20Regular />}
        disabledFocusable={!canReject}
        onClick={() => onDecide("rejected")}
      >
        Reject
      </Button>
      <Button
        appearance="primary"
        size="large"
        icon={<Checkmark20Filled />}
        disabledFocusable={!canApprove}
        className={classes.approve}
        onClick={() => onDecide("approved")}
      >
        Approve
      </Button>
    </FloatingBar>
  )
}
