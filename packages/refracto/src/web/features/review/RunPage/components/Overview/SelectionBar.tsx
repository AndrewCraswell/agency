import {
  Body1Strong,
  Button,
  Menu,
  MenuItem,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Tooltip
} from "@fluentui/react-components"
import {
  Checkmark20Filled,
  Dismiss20Regular,
  DismissCircle20Regular,
  MoreHorizontal20Regular,
  Pulse20Regular
} from "@fluentui/react-icons"
import type { Change, RunDetails, Verdict } from "../../../../../../review/model.ts"
import { BarDivider } from "../../../../../shared/components/FloatingBar/BarDivider.tsx"
import { FloatingBar } from "../../../../../shared/components/FloatingBar/FloatingBar.tsx"
import { Hint } from "../../../../../shared/components/Hint/Hint.tsx"
import { useSelectionBarStyles } from "./SelectionBar.styles.ts"

export interface SelectionBarProps {
  changes: readonly Change[]
  unit: RunDetails["unit"]
  canApprove: boolean
  onDecide: (verdict: Verdict) => void
  onClear: () => void
  onMarkFlaky: () => void
}

/** What people can do with everything they selected at once. */
export function SelectionBar({ changes, unit, canApprove, onDecide, onClear, onMarkFlaky }: SelectionBarProps) {
  const classes = useSelectionBarStyles()
  const canBeFlaky = unit === "story" && changes.every(({ status }) => status !== "new")

  return (
    <FloatingBar label="Selection" bottom={24}>
      <Body1Strong className={classes.count}>{changes.length} selected</Body1Strong>
      <Hint label="Clear selection">
        <Button appearance="subtle" size="large" icon={<Dismiss20Regular />} onClick={onClear} />
      </Hint>
      <BarDivider />
      <Button appearance="subtle" size="large" icon={<DismissCircle20Regular />} onClick={() => onDecide("rejected")}>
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
      {canBeFlaky && (
        <Menu positioning="above-end">
          <MenuTrigger disableButtonEnhancement>
            <Tooltip content="More for the selection" relationship="label">
              <Button appearance="subtle" size="large" icon={<MoreHorizontal20Regular />} />
            </Tooltip>
          </MenuTrigger>
          <MenuPopover>
            <MenuList>
              <MenuItem icon={<Pulse20Regular />} onClick={onMarkFlaky}>
                Mark as flaky
              </MenuItem>
            </MenuList>
          </MenuPopover>
        </Menu>
      )}
    </FloatingBar>
  )
}
