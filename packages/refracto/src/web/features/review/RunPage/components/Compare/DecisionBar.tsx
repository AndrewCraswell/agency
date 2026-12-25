import { Body1Strong, Button, mergeClasses, ToggleButton, Tooltip } from "@fluentui/react-components"
import {
  Checkmark20Filled,
  ChevronDown20Regular,
  ChevronUp20Regular,
  DismissCircle20Regular,
  WeatherSnowflake20Filled,
  WeatherSnowflake20Regular
} from "@fluentui/react-icons"
import { plural } from "../../../../../../plural.ts"
import type { Shot, Verdict } from "../../../../../../review/model.ts"
import type { Screenshot } from "../../../../../../review/verdicts.ts"
import { ConfirmDialog } from "../../../../../shared/components/ConfirmDialog/ConfirmDialog.tsx"
import { Hint } from "../../../../../shared/components/Hint/Hint.tsx"
import { StatusIcon, type Status } from "../../../../../shared/components/StatusIcon/StatusIcon.tsx"
import type { Review } from "../../../useReview.ts"
import { useDecisionBarStyles } from "./DecisionBar.styles.ts"

export interface DecisionBarProps {
  current: Screenshot
  review: Review
  /** Without room, the bar keeps every button, but only "Approve" keeps its word. */
  isRoomy: boolean
  /** A picture didn't load, so nobody can approve what it shows. */
  isBroken: boolean
  showsFlaky: boolean
  /** Why nobody can mark this story as flaky, or null when they can. */
  flakyProblem: string | null
  onMove: (step: number) => void
  onDecide: (verdict: Verdict) => void
  onToggleFlaky: () => void
}

/**
 * Decide on a screenshot, and go on to the next one. Every button keeps its place, whatever the state of the story. Where a
 * mode looks the same as before, there is nothing to approve or reject.
 */
export function DecisionBar(props: DecisionBarProps) {
  const { current, review, isRoomy, isBroken, showsFlaky, flakyProblem } = props
  const { onMove, onDecide, onToggleFlaky } = props
  const classes = useDecisionBarStyles()
  const { change, shot } = current
  const verdict = review.verdictOfShot(current)
  const size = isRoomy ? "large" : "medium"
  const approveProblem = review.findBlock(current)?.reason ?? (isBroken ? "Load both pictures first" : null)
  const rejectProblem = review.canReject(current) ? null : "The story failed, so there’s no picture to reject"
  const screenshots = plural(change.size ?? 1, "screenshot")
  const decision = describeDecision(shot, verdict)
  const isFlaky = change.flaky !== null

  const rejectAll = (
    <Button appearance="subtle" size={size} icon={<DismissCircle20Regular />} className={classes.action}>
      {isRoomy && "Reject all"}
    </Button>
  )

  return (
    <>
      <Hint label="Previous (K)">
        <Button appearance="subtle" icon={<ChevronUp20Regular />} onClick={() => onMove(-1)} />
      </Hint>
      <Hint label="Next (J)">
        <Button appearance="subtle" icon={<ChevronDown20Regular />} onClick={() => onMove(1)} />
      </Hint>
      {showsFlaky && (
        <Hint
          label={flakyProblem ?? (isFlaky ? "Not flaky (F)" : "Mark as flaky (F)")}
          isDescription={flakyProblem !== null}
        >
          <ToggleButton
            appearance="subtle"
            size={size}
            checked={isFlaky}
            icon={isFlaky ? <WeatherSnowflake20Filled /> : <WeatherSnowflake20Regular />}
            aria-label="Flaky"
            disabledFocusable={flakyProblem !== null}
            className={classes.action}
            onClick={onToggleFlaky}
          >
            {isRoomy && "Flaky"}
          </ToggleButton>
        </Hint>
      )}
      {decision &&
        (isRoomy || !verdict ? (
          <span className={classes.decision}>
            <StatusIcon status={decision.status} />
            <Body1Strong>{decision.label}</Body1Strong>
          </span>
        ) : (
          <Hint label={decision.label}>
            <StatusIcon status={decision.status} aria-label={decision.label} className={classes.result} />
          </Hint>
        ))}
      {verdict && review.isLive && (
        <Button
          appearance="subtle"
          size={size}
          className={isRoomy ? classes.action : classes.approve}
          onClick={() => review.takeBack([current])}
        >
          Undo
        </Button>
      )}
      {review.isLive && !verdict && shot.toDecide !== null && (
        <>
          {change.size !== null ? (
            <>
              <ConfirmDialog
                title={`Reject ${screenshots}?`}
                action="Reject all"
                trigger={
                  isRoomy ? (
                    rejectAll
                  ) : (
                    <Tooltip content="Reject all" relationship="label">
                      {rejectAll}
                    </Tooltip>
                  )
                }
                onConfirm={() => onDecide("rejected")}
              >
                {change.subtitle} will be marked as not wanted.
              </ConfirmDialog>
              <ConfirmDialog
                title={`Approve ${screenshots}?`}
                action="Approve all"
                trigger={
                  <Button appearance="primary" size={size} icon={<Checkmark20Filled />} className={classes.action}>
                    Approve all
                  </Button>
                }
                onConfirm={() => onDecide("approved")}
              >
                They all have the same change. You can undo this before you submit.
              </ConfirmDialog>
            </>
          ) : (
            <>
              <Hint label={rejectProblem ?? "Reject (R)"} isDescription={rejectProblem !== null}>
                <Button
                  appearance="subtle"
                  size={size}
                  icon={<DismissCircle20Regular />}
                  aria-label="Reject"
                  disabledFocusable={rejectProblem !== null}
                  className={classes.action}
                  onClick={() => onDecide("rejected")}
                >
                  {isRoomy && "Reject"}
                </Button>
              </Hint>
              <Hint label={approveProblem ?? "Approve (A)"} isDescription={approveProblem !== null}>
                <Button
                  appearance="primary"
                  size={size}
                  icon={<Checkmark20Filled />}
                  aria-label="Approve"
                  disabledFocusable={approveProblem !== null}
                  className={mergeClasses(classes.approve, isRoomy && classes.roomyApprove)}
                  onClick={() => onDecide("approved")}
                >
                  Approve
                </Button>
              </Hint>
            </>
          )}
        </>
      )}
    </>
  )
}

/** Says what was decided, or that nobody has to. */
function describeDecision(
  { toDecide, hasFailed }: Shot,
  verdict: Verdict | null
): { status: Status; label: string } | null {
  if (toDecide === null) {
    return hasFailed ? { status: "error", label: "Already failing on main" } : null
  }

  if (verdict === "rejected") {
    return { status: "failed", label: "Rejected" }
  }

  return verdict && { status: "passed", label: toDecide === "issues" ? "Issues ignored" : "Approved" }
}
