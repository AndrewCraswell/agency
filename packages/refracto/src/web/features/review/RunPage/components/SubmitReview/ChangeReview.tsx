import { Button, Spinner } from "@fluentui/react-components"
import { ArrowCounterclockwise20Regular } from "@fluentui/react-icons"
import { useWithdrawReviewMutation } from "../../../../../shared/api/reviewApi.ts"
import { useSave } from "../../../../../shared/hooks/useSave.ts"
import { useSubmitReviewStyles } from "./SubmitReview.styles.ts"

export interface ChangeReviewProps {
  runId: string
}

/** Takes a submitted review back, so that it can be changed. */
export function ChangeReview({ runId }: ChangeReviewProps) {
  const classes = useSubmitReviewStyles()
  const save = useSave()
  const [withdrawReview, { isLoading }] = useWithdrawReviewMutation()

  return (
    <Button
      icon={isLoading ? <Spinner size="tiny" aria-hidden /> : <ArrowCounterclockwise20Regular />}
      disabledFocusable={isLoading}
      className={classes.button}
      onClick={() => void save("Your review wasn’t reopened", () => withdrawReview(runId).unwrap())}
    >
      Change your review
    </Button>
  )
}
