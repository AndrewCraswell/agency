import { Button, mergeClasses } from "@fluentui/react-components"
import {
  Checkmark20Filled,
  ChevronDown20Regular,
  ChevronUp20Regular,
  DismissCircle20Regular,
  WeatherSnowflake20Regular
} from "@fluentui/react-icons"
import { useDecisionBarStyles } from "./DecisionBar.styles.ts"

export interface DecisionBarSkeletonProps {
  /** The same as for `DecisionBar`. */
  isRoomy: boolean
}

/** The buttons of `DecisionBar` while the screenshot loads. Each one is where it stays, but nobody can use it yet. */
export function DecisionBarSkeleton({ isRoomy }: DecisionBarSkeletonProps) {
  const classes = useDecisionBarStyles()
  const size = isRoomy ? "large" : "medium"

  return (
    <>
      <Button appearance="subtle" icon={<ChevronUp20Regular />} aria-label="Previous" disabled />
      <Button appearance="subtle" icon={<ChevronDown20Regular />} aria-label="Next" disabled />
      <Button
        appearance="subtle"
        size={size}
        icon={<WeatherSnowflake20Regular />}
        aria-label="Flaky"
        disabled
        className={classes.action}
      >
        {isRoomy && "Flaky"}
      </Button>
      <Button
        appearance="subtle"
        size={size}
        icon={<DismissCircle20Regular />}
        aria-label="Reject"
        disabled
        className={classes.action}
      >
        {isRoomy && "Reject"}
      </Button>
      <Button
        appearance="primary"
        size={size}
        icon={<Checkmark20Filled />}
        disabled
        className={mergeClasses(classes.approve, isRoomy && classes.roomyApprove)}
      >
        Approve
      </Button>
    </>
  )
}
