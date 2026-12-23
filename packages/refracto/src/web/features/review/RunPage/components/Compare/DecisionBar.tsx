import { Body1Strong, Button, mergeClasses, Tooltip } from "@fluentui/react-components"
import {
  Checkmark20Filled,
  ChevronLeft20Regular,
  ChevronRight20Regular,
  DismissCircle20Regular
} from "@fluentui/react-icons"
import { plural } from "../../../../../../plural.ts"
import type { Change, RunDetails, Verdict } from "../../../../../../review/model.ts"
import { ConfirmDialog } from "../../../../../shared/components/ConfirmDialog/ConfirmDialog.tsx"
import { Hint } from "../../../../../shared/components/Hint/Hint.tsx"
import { StatusIcon } from "../../../../../shared/components/StatusIcon/StatusIcon.tsx"
import type { EvidenceTab, Flag } from "../../../../../shared/state/review.ts"
import type { Review } from "../../../useReview.ts"
import { useDecisionBarStyles } from "./DecisionBar.styles.ts"

export interface DecisionBarProps {
  run: RunDetails
  change: Change
  review: Review
  isRoomy: boolean
  /** Whether people can go to another change from here. */
  showsSteps: boolean
  /** A picture didn't load, so nobody can approve what it shows. */
  isBroken: boolean
  onMove: (step: number) => void
  onDecide: (verdict: Verdict) => void
  onToggleFlaky: () => void
  onShowBlock: (tab: EvidenceTab) => void
}

/** Approve or reject, and go on to the next change. */
export function DecisionBar(props: DecisionBarProps) {
  const { run, change, review, isRoomy, showsSteps, isBroken, onMove, onDecide, onToggleFlaky, onShowBlock } = props
  const classes = useDecisionBarStyles()
  const verdict = review.verdictOf(change)
  const isSetAside = review.isSetAside(change)
  const block = review.findBlock(change)
  const size = isRoomy ? "large" : "medium"
  const approveHint = block?.reason ?? (isBroken ? "Load both pictures first" : "Approve (A)")
  const screenshots = plural(change.size, "screenshot")
  const decision = describeDecision(change, verdict)

  return (
    <>
      {showsSteps && (
        <>
          <Hint label="Previous (K)">
            <Button appearance="subtle" icon={<ChevronLeft20Regular />} onClick={() => onMove(-1)} />
          </Hint>
          <Hint label="Next (J)">
            <Button appearance="subtle" icon={<ChevronRight20Regular />} onClick={() => onMove(1)} />
          </Hint>
        </>
      )}
      {(verdict || isSetAside) && (
        <>
          <span className={classes.decision}>
            <StatusIcon status={decision.status} />
            <Body1Strong>{decision.label}</Body1Strong>
          </span>
          {review.isLive && change.needsDecision && (
            <Button
              appearance="subtle"
              size={size}
              className={classes.action}
              onClick={() => (verdict ? review.decide([change], null) : onToggleFlaky())}
            >
              {verdict ? "Undo" : "Not flaky"}
            </Button>
          )}
        </>
      )}
      {review.isLive && !verdict && !isSetAside && (
        <>
          {block && (
            <Tooltip content={block.reason} relationship="description">
              <Button
                appearance="subtle"
                aria-label={block.label}
                icon={<StatusIcon status={block.tab === "tests" ? "failed" : "warning"} />}
                onClick={() => onShowBlock(block.tab)}
              />
            </Tooltip>
          )}
          {run.unit === "screenshot" ? (
            <>
              <ConfirmDialog
                title={`Reject ${screenshots}?`}
                action="Reject all"
                trigger={
                  <Button appearance="subtle" size={size} icon={<DismissCircle20Regular />} className={classes.action}>
                    Reject all
                  </Button>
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
              <Hint label="Reject (R)">
                <Button
                  appearance="subtle"
                  size={size}
                  icon={<DismissCircle20Regular />}
                  aria-label="Reject"
                  className={classes.action}
                  onClick={() => onDecide("rejected")}
                >
                  Reject
                </Button>
              </Hint>
              <Hint label={approveHint}>
                <Button
                  appearance="primary"
                  size={size}
                  icon={<Checkmark20Filled />}
                  aria-label="Approve"
                  disabledFocusable={block !== null || isBroken}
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

/** Says what was decided, or why nobody has to. */
function describeDecision({ needsDecision }: Change, verdict: Verdict | null): Flag {
  if (!needsDecision) {
    return { status: "error", label: "Already failing on main" }
  }

  if (!verdict) {
    return { status: "flaky", label: "Flaky, set aside" }
  }

  return verdict === "approved" ? { status: "passed", label: "Approved" } : { status: "failed", label: "Rejected" }
}
