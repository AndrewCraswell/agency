import { useEffect } from "react"
import type { RunDetails } from "../../../../../../review/model.ts"
import { useSize } from "../../../../../shared/hooks/useSize.ts"
import { useMessageSpace } from "../../../../../shared/state/messageSpace.ts"
import type { Review } from "../../../useReview.ts"
import { ApproveAll } from "./ApproveAll.tsx"
import { useChangeListFooterStyles } from "./ChangeListFooter.styles.ts"
import { ReviewProgress } from "./ReviewProgress.tsx"

export interface ChangeListFooterProps {
  run: RunDetails
  review: Review
  onApproveAll: () => void
}

/** How far the review is, and the short way to its end. Messages about each decision appear above it. */
export function ChangeListFooter({ run, review, onApproveAll }: ChangeListFooterProps) {
  const classes = useChangeListFooterStyles()
  const [measure, { height }] = useSize<HTMLDivElement>()

  useEffect(() => {
    useMessageSpace.setState({ taken: height })

    return () => useMessageSpace.setState({ taken: 0 })
  }, [height])

  return (
    <div ref={measure} className={classes.root}>
      <ReviewProgress run={run} review={review} />
      {review.isLive && review.ready.length > 0 && <ApproveAll review={review} onConfirm={onApproveAll} />}
    </div>
  )
}
