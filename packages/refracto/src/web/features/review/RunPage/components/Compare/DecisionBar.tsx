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
import type { Change, RunDetails, Verdict } from "../../../../../../review/model.ts"
import { ConfirmDialog } from "../../../../../shared/components/ConfirmDialog/ConfirmDialog.tsx"
import { Hint } from "../../../../../shared/components/Hint/Hint.tsx"
import { StatusIcon } from "../../../../../shared/components/StatusIcon/StatusIcon.tsx"
import type { Flag } from "../../../../../shared/state/review.ts"
import type { Review } from "../../../useReview.ts"
import { useDecisionBarStyles } from "./DecisionBar.styles.ts"

export interface DecisionBarProps {
  run: RunDetails
  change: Change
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

/** Decide on a change, and go on to the next one. Every button keeps its place, whatever the state of the story. */
export function DecisionBar(props: DecisionBarProps) {
  const { run, change, review, isRoomy, isBroken, showsFlaky, flakyProblem } = props
  const { onMove, onDecide, onToggleFlaky } = props
  const classes = useDecisionBarStyles()
  const verdict = review.verdictOf(change)
  const size = isRoomy ? "large" : "medium"
  const approveProblem = review.findBlock(change)?.reason ?? (isBroken ? "Load both pictures first" : null)
  const rejectProblem = review.canReject(change) ? null : "The story failed, so there’s no picture to reject"
  const screenshots = plural(change.size, "screenshot")
  const decision = describeDecision(change, verdict)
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
          onClick={() => review.decide([change], null)}
        >
          Undo
        </Button>
      )}
      {review.isLive && !verdict && change.needsDecision && (
        <>
          {run.unit === "screenshot" ? (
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
function describeDecision({ needsDecision }: Change, verdict: Verdict | null): Flag | null {
  if (!needsDecision) {
    return { status: "error", label: "Already failing on main" }
  }

  if (!verdict) {
    return null
  }

  return verdict === "approved" ? { status: "passed", label: "Approved" } : { status: "failed", label: "Rejected" }
}
