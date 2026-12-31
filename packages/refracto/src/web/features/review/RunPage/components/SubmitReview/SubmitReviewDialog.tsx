import {
  Button,
  Caption1,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  Label,
  Spinner
} from "@fluentui/react-components"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import type { RunDetails } from "../../../../../../review/model.ts"
import { listScreenshots } from "../../../../../../review/verdicts.ts"
import { useGetConversationsQuery } from "../../../../../shared/api/reviewApi.ts"
import { AvatarStack } from "../../../../../shared/components/AvatarStack/AvatarStack.tsx"
import { CommentBox } from "../../../../../shared/components/CommentBox/CommentBox.tsx"
import { EMPTY_COMMENT } from "../../../../../shared/components/CommentBox/commentDraft.ts"
import { linkToConversation } from "../../../../../shared/components/Conversation/Conversation.utils.ts"
import { InlineMessage } from "../../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { MarkedAvatar } from "../../../../../shared/components/MarkedAvatar/MarkedAvatar.tsx"
import { Quiet } from "../../../../../shared/components/Quiet/Quiet.tsx"
import { useMe } from "../../../../../shared/hooks/useMe.ts"
import { firstNameOf } from "../../../../../shared/names.ts"
import { useCommentsPanel } from "../../../useCommentsPanel.ts"
import { useDecidedList } from "../../../useDecidedList.ts"
import type { Review } from "../../../useReview.ts"
import { DecisionRow } from "./DecisionRow.tsx"
import { describeNextStep, describeSubmitProblem, findStanding, NOT_SENT, type Standing } from "./SubmitReview.utils.ts"
import { useSubmitReviewDialogStyles } from "./SubmitReviewDialog.styles.ts"
import type { SendReview } from "./useSendReview.ts"

export interface SubmitReviewDialogProps {
  run: RunDetails
  review: Review
  sending: SendReview
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
}

/** The last step of a review. Everything before it can still be undone. */
export function SubmitReviewDialog({ run, review, sending, isOpen, onOpenChange }: SubmitReviewDialogProps) {
  const classes = useSubmitReviewDialogStyles()
  const navigate = useNavigate()
  const panel = useCommentsPanel()
  const [, setDecidedList] = useDecidedList()
  const { me } = useMe()
  const conversations = useGetConversationsQuery(run.id)
  const { problem, isSending } = sending
  const [wasTried, setWasTried] = useState(false)
  const note = { ...EMPTY_COMMENT, text: review.note, mentions: review.mentions, guests: review.guests }
  const screenshots = listScreenshots(run.changes).filter(({ shot }) => shot.toDecide !== null)
  const rejected = screenshots.filter((screenshot) => review.verdictOfShot(screenshot) === "rejected")
  const approved = screenshots.filter((screenshot) => review.verdictOfShot(screenshot) === "approved")
  const flaky = screenshots.filter((screenshot) => review.verdictOfShot(screenshot) === null)
  const isRejecting = review.counts.rejected > 0
  const isNoteMissing = isRejecting && !review.note.trim()
  const showsMissingNote = wasTried && isNoteMissing
  const standing = findStanding(run, me?.id)
  const nextStep = describeNextStep(run, isRejecting, standing)
  const askWhat = run.author ? `What should ${firstNameOf(run.author.name)} fix?` : "What needs fixing?"
  const noteLabel = isRejecting ? askWhat : "Note (optional)"
  // Someone who rejects doesn't have to wait for answers to a comment. An approval does.
  const [held, ...othersHeld] = isRejecting ? [] : review.holding
  const isUnsure = !isRejecting && !conversations.data

  function showHeld() {
    onOpenChange(false)

    if (othersHeld.length > 0) {
      panel.show()
    } else if (held) {
      void navigate(linkToConversation(run.id, held))
    }
  }

  async function handleSubmit() {
    if (isNoteMissing) {
      setWasTried(true)

      return
    }

    if (await sending.send()) {
      onOpenChange(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(_, { open }) => onOpenChange(open)}>
      <DialogTrigger disableButtonEnhancement>
        <Button appearance="primary" className={classes.button}>
          Submit review
        </Button>
      </DialogTrigger>
      <DialogSurface className={classes.surface}>
        <DialogBody>
          <DialogTitle>{isRejecting ? "Request changes?" : "Approve this run?"}</DialogTitle>
          <DialogContent className={classes.content}>
            {problem && (
              <InlineMessage intent="error" title={NOT_SENT}>
                {describeSubmitProblem(problem)}
              </InlineMessage>
            )}
            {isUnsure && conversations.isError && (
              <InlineMessage
                intent="error"
                title="Comments didn’t load."
                action={{ label: "Try again", onClick: conversations.refetch }}
              >
                One of them could block this approval.
              </InlineMessage>
            )}
            {held && (
              <InlineMessage
                intent="warning"
                title={
                  othersHeld.length > 0
                    ? `${othersHeld.length + 1} comments have to be resolved first.`
                    : "A comment has to be resolved first."
                }
                action={{ label: othersHeld.length > 0 ? "Open comments" : "Open comment", onClick: showHeld }}
              />
            )}
            <div className={classes.rows}>
              {(["rejected", "approved", "flaky"] as const).map((decision) => (
                <DecisionRow
                  key={decision}
                  run={run}
                  decision={decision}
                  total={run.overview && decision !== "flaky" ? review.counts[decision] : undefined}
                  screenshots={{ rejected, approved, flaky }[decision]}
                  onShowAll={
                    decision === "flaky"
                      ? undefined
                      : () => {
                          onOpenChange(false)
                          void setDecidedList(decision)
                        }
                  }
                />
              ))}
            </div>
            <div className={classes.note}>
              <Label required={isRejecting}>{noteLabel}</Label>
              <CommentBox
                kind="note"
                label={noteLabel}
                draft={note}
                run={run}
                isInvalid={showsMissingNote}
                onChange={({ text, mentions, guests }) => review.setNote({ text, mentions, guests })}
              />
              {showsMissingNote && (
                <Caption1 role="alert" className={classes.missing}>
                  Add a short note
                </Caption1>
              )}
            </div>
            {nextStep && (
              <span className={classes.nextStep}>
                {!isRejecting && <StandingPeople {...standing} />}
                <Quiet>{nextStep}</Quiet>
              </span>
            )}
          </DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button className={classes.button}>Keep reviewing</Button>
            </DialogTrigger>
            <Button
              appearance="primary"
              icon={isSending ? <Spinner size="tiny" aria-hidden /> : undefined}
              disabledFocusable={isSending || held !== undefined || isUnsure}
              className={classes.button}
              onClick={handleSubmit}
            >
              {describeAction(isRejecting, isSending)}
            </Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}

function StandingPeople({ against: [first], quiet }: Pick<Standing, "against" | "quiet">) {
  if (first) {
    return <MarkedAvatar name={first.person.name} mark="rejected" />
  }

  return quiet.length > 0 && <AvatarStack size={28} people={quiet.map(({ person }) => person)} />
}

function describeAction(isRejecting: boolean, isSending: boolean): string {
  if (isSending) {
    return "Sending"
  }

  return isRejecting ? "Request changes" : "Approve run"
}
