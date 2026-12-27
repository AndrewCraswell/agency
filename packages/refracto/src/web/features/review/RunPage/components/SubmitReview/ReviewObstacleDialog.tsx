import {
  Button,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  Spinner
} from "@fluentui/react-components"
import { useWindowEvent } from "@mantine/hooks"
import { useState, type MouseEvent } from "react"
import type { RunDetails } from "../../../../../../review/model.ts"
import { connectUrl } from "../../../../../shared/api/signInApi.ts"
import { ConnectionPicture } from "../../../../../shared/components/ConnectionPicture/ConnectionPicture.tsx"
import { isPlainClick } from "../../../../../shared/isPlainClick.ts"
import type { Review } from "../../../useReview.ts"
import { AskSomeoneElse } from "./AskSomeoneElse.tsx"
import { useReviewObstacleDialogStyles } from "./ReviewObstacleDialog.styles.ts"
import { UnsentReview } from "./UnsentReview.tsx"
import type { ReviewObstacle, SendReview } from "./useSendReview.ts"

export interface ReviewObstacleDialogProps {
  run: RunDetails
  review: Review
  sending: SendReview
  obstacle: ReviewObstacle
}

interface Words {
  title: string
  text: string
  /** Leads to GitHub. Without it, the review is only sent again. */
  connect?: string
}

/** Says what a review still needs before it can be sent, and helps with that. Its decisions stay as they are. */
export function ReviewObstacleDialog({ run, review, sending, obstacle }: ReviewObstacleDialogProps) {
  const classes = useReviewObstacleDialogStyles()
  const [isLeaving, setIsLeaving] = useState(false)
  // Someone who comes back with the browser's button finds the dialog as they left it.
  useWindowEvent("pageshow", () => setIsLeaving(false))

  if (obstacle.kind === "cannotPush" || obstacle.kind === "viewer") {
    return <AskSomeoneElse message={obstacle.message} onClose={sending.forget} />
  }

  const isRejecting = Object.values(review.toSubmission().verdicts).some((shots) =>
    Object.values(shots).includes("rejected")
  )

  const { title, text, connect } = describe(obstacle, isRejecting)
  const isSending = obstacle.kind === "sending"

  function handleLeave(event: MouseEvent) {
    if (isPlainClick(event)) {
      sending.keep()
      setIsLeaving(true)
    }
  }

  return (
    <Dialog open onOpenChange={() => !isSending && sending.forget()}>
      <DialogSurface className={classes.surface}>
        <div className={classes.picture}>
          <ConnectionPicture isConnected={isSending} />
        </div>
        <DialogBody>
          <DialogTitle>{title}</DialogTitle>
          <DialogContent className={classes.content}>
            {text}
            <UnsentReview run={run} />
          </DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button className={classes.button} disabledFocusable={isSending}>
                Cancel
              </Button>
            </DialogTrigger>
            {connect ? (
              <Button
                as="a"
                href={connectUrl(`${location.pathname}${location.search}`)}
                appearance="primary"
                className={classes.button}
                icon={isLeaving ? <Spinner size="tiny" aria-hidden /> : undefined}
                onClick={handleLeave}
              >
                {isLeaving ? "Opening GitHub…" : connect}
              </Button>
            ) : (
              <Button
                appearance="primary"
                className={classes.button}
                icon={isSending ? <Spinner size="tiny" aria-hidden /> : undefined}
                disabledFocusable={isSending}
                onClick={() => void sending.sendAgain()}
              >
                {isSending ? "Sending" : "Try again"}
              </Button>
            )}
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}

function describe(obstacle: Exclude<ReviewObstacle, { kind: "cannotPush" | "viewer" }>, isRejecting: boolean): Words {
  switch (obstacle.kind) {
    case "connectionExpired":
      return {
        title: "Connect GitHub again",
        text: "Your connection has expired.",
        connect: "Connect GitHub"
      }
    case "declined":
      return {
        title: "GitHub didn’t connect",
        text: `Try again, or ${isRejecting ? "send your review" : "approve"} later.`,
        connect: "Try again"
      }
    case "unavailable":
      return {
        title: "GitHub isn’t answering",
        text: "Try again in a minute.",
        connect: "Try again"
      }
    case "notSent":
      return {
        title: "Your review wasn’t sent",
        text: obstacle.message
      }
    case "sending":
      return { title: "GitHub is connected", text: "Your review is on its way." }
    case "notConnected":
      return {
        title: isRejecting ? "Connect GitHub to request changes" : "Connect GitHub to approve",
        text: `Your ${isRejecting ? "answer" : "approval"} is saved in the pull request, under your name.`,
        connect: "Connect GitHub"
      }
  }
}
