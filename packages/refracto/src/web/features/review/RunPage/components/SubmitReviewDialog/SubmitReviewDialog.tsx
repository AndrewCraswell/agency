import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  Field,
  Spinner,
  Textarea
} from "@fluentui/react-components"
import { Send20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import type { RunDetails } from "../../../../../../review/model.ts"
import { describeError } from "../../../../../shared/api/describeError.ts"
import { useSubmitReviewMutation } from "../../../../../shared/api/reviewApi.ts"
import { Hint } from "../../../../../shared/components/Hint/Hint.tsx"
import { InlineMessage } from "../../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { Quiet } from "../../../../../shared/components/Quiet/Quiet.tsx"
import { useNotify } from "../../../../../shared/hooks/useNotify.tsx"
import { useDrafts } from "../../../../../shared/state/drafts.ts"
import type { Review } from "../../../useReview.ts"
import { DecisionRow } from "./DecisionRow.tsx"
import { useSubmitReviewDialogStyles } from "./SubmitReviewDialog.styles.ts"

export interface SubmitReviewDialogProps {
  run: RunDetails
  review: Review
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

/** The last step of a review. Everything before it can still be undone. */
export function SubmitReviewDialog({ run, review, isOpen, onOpenChange }: SubmitReviewDialogProps) {
  const classes = useSubmitReviewDialogStyles()
  const navigate = useNavigate()
  const notify = useNotify()
  const discard = useDrafts((store) => store.discard)
  const [submitReview, { isLoading, error }] = useSubmitReviewMutation()
  const [wasTried, setWasTried] = useState(false)
  const rejected = run.changes.filter((change) => review.verdictOf(change) === "rejected")
  const approved = run.changes.filter((change) => review.verdictOf(change) === "approved")
  const flaky = run.changes.filter((change) => change.needsDecision && review.isSetAside(change))
  const isRejecting = rejected.length > 0
  const isIncomplete = review.open.length > 0
  const isNoteMissing = isRejecting && !review.note.trim()
  const outcomeText = describeOutcome(isRejecting, run.pullRequest !== null)
  const firstName = run.author?.name.split(" ")[0]
  const noteLabel = firstName ? `What should ${firstName} fix?` : "What needs fixing?"

  async function handleSubmit() {
    if (isNoteMissing) {
      setWasTried(true)
      return
    }

    const { error: problem } = await submitReview({
      runId: run.id,
      submission: review.toSubmission(review.note.trim())
    })

    if (!problem) {
      onOpenChange(false)
      discard(run.id)
      notify({ title: isRejecting ? "Changes requested" : "Run approved", body: outcomeText.done(run.author?.name) })
      await navigate({ to: "/runs" })
    }
  }

  const trigger = (
    <Button appearance="primary" icon={<Send20Regular />} disabledFocusable={isIncomplete} className={classes.trigger}>
      Submit review
    </Button>
  )

  return (
    <Dialog open={isOpen} onOpenChange={(_, { open }) => onOpenChange(open)}>
      {isIncomplete ? (
        <Hint isDescription label="Decide on every change first">
          {trigger}
        </Hint>
      ) : (
        <DialogTrigger disableButtonEnhancement>{trigger}</DialogTrigger>
      )}
      <DialogSurface className={classes.surface}>
        <DialogBody>
          <DialogTitle>{isRejecting ? "Request changes?" : "Approve this run?"}</DialogTitle>
          <DialogContent className={classes.content}>
            {error && (
              <InlineMessage intent="error" title="Your review wasn’t sent.">
                {describeSubmitProblem(error)}
              </InlineMessage>
            )}
            <DecisionRow label="rejected" status="failed" changes={rejected} />
            <DecisionRow label="approved" status="passed" changes={approved} />
            <DecisionRow label="flaky" status="flaky" changes={flaky} />
            <Field
              label={isRejecting ? noteLabel : "Note (optional)"}
              required={isRejecting}
              validationMessage={wasTried && isNoteMissing ? "Add a short note" : undefined}
            >
              <Textarea value={review.note} rows={3} onChange={(_, { value }) => review.setNote(value)} />
            </Field>
            <Quiet>{outcomeText.before}</Quiet>
          </DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button className={classes.trigger}>Keep reviewing</Button>
            </DialogTrigger>
            <Button
              appearance="primary"
              icon={isLoading ? <Spinner size="tiny" /> : undefined}
              disabledFocusable={isLoading}
              className={classes.trigger}
              onClick={handleSubmit}
            >
              {describeAction(isRejecting, isLoading)}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}

function describeAction(isRejecting: boolean, isSending: boolean): string {
  if (isSending) {
    return "Sending"
  }

  return isRejecting ? "Request changes" : "Approve run"
}

/** Says what submitting does. Only a run for a pull request can block or allow a merge. */
function describeOutcome(isRejecting: boolean, hasPullRequest: boolean) {
  if (isRejecting) {
    return hasPullRequest
      ? {
          before: "The pull request stays blocked until a new run is approved.",
          done: (author = "The author") => `${author} will see your note on the pull request.`
        }
      : { before: "The baseline gets no new pictures.", done: () => "Your note is saved with the run." }
  }

  return hasPullRequest
    ? {
        before: "These pictures become the new baseline when the pull request merges.",
        done: () => "The pull request can merge now."
      }
    : { before: "These pictures become the new baseline.", done: () => "Its pictures are the new baseline." }
}

function describeSubmitProblem(error: unknown): string {
  const { message, isAnswered } = describeError(error)

  return isAnswered ? `${message} Your decisions are saved.` : "Your decisions are saved. Try again."
}
