import { Body1Strong, Button } from "@fluentui/react-components"
import {
  Checkmark20Regular,
  Dismiss20Regular,
  DismissCircle20Regular,
  WeatherSnowflake20Regular
} from "@fluentui/react-icons"
import type { Change, Verdict } from "../../../../../../review/model.ts"
import { Hint } from "../../../../../shared/components/Hint/Hint.tsx"
import type { Review } from "../../../useReview.ts"
import { describeFlakyProblem } from "./describeFlakyProblem.ts"
import { useSelectionActionsStyles } from "./SelectionActions.styles.ts"
import type { Selection } from "./useSelection.ts"

export interface SelectionActionsProps {
  selection: Selection
  review: Review
  onDecide: (verdict: Verdict) => void
  onMarkFlaky: () => void
}

/** What people can do with every story that they selected. */
export function SelectionActions({ selection, review, onDecide, onMarkFlaky }: SelectionActionsProps) {
  const { changes, screenshots, clear } = selection
  const classes = useSelectionActionsStyles()

  const approveProblem = findProblem(
    screenshots,
    ({ change }) => change,
    (screenshot) => review.findBlock(screenshot)?.reason ?? null
  )

  const rejectProblem = screenshots.every(review.canReject) ? null : "A story failed, so there’s no picture to reject"

  const flakyProblem = changes.every(({ flaky }) => flaky !== null)
    ? "Already marked as flaky"
    : findProblem(changes, (change) => change, describeFlakyProblem)

  return (
    <section aria-label="Selection" className={classes.root}>
      <div className={classes.heading}>
        <Body1Strong aria-live="polite" className={classes.count}>
          {changes.length} selected
        </Body1Strong>
        {changes.every(({ size }) => size === null) && (
          <Hint label={flakyProblem ?? "Mark as flaky"} isDescription={flakyProblem !== null}>
            <Button
              appearance="subtle"
              size="small"
              icon={<WeatherSnowflake20Regular />}
              aria-label="Mark as flaky"
              disabledFocusable={flakyProblem !== null}
              onClick={onMarkFlaky}
            />
          </Hint>
        )}
        <Hint label="Clear selection">
          <Button appearance="subtle" size="small" icon={<Dismiss20Regular />} onClick={clear} />
        </Hint>
      </div>
      <div className={classes.decisions}>
        <Hint label={rejectProblem ?? "Reject selected"} isDescription={rejectProblem !== null}>
          <Button
            icon={<DismissCircle20Regular />}
            aria-label="Reject selected"
            disabledFocusable={rejectProblem !== null}
            className={classes.decision}
            onClick={() => onDecide("rejected")}
          >
            Reject
          </Button>
        </Hint>
        <Hint label={approveProblem ?? "Approve selected"} isDescription={approveProblem !== null}>
          <Button
            appearance="primary"
            icon={<Checkmark20Regular />}
            aria-label="Approve selected"
            disabledFocusable={approveProblem !== null}
            className={classes.decision}
            onClick={() => onDecide("approved")}
          >
            Approve
          </Button>
        </Hint>
      </div>
    </section>
  )
}

/** Names the first story that something is in the way of, because people can't tell from the count which one it is. */
function findProblem<T>(
  items: readonly T[],
  storyOf: (item: T) => Change,
  describe: (item: T) => string | null
): string | null {
  for (const item of items) {
    const problem = describe(item)

    if (problem) {
      const { title, subtitle } = storyOf(item)

      return `${title} ${subtitle}: ${problem}`
    }
  }

  return null
}
