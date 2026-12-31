import { Spinner } from "@fluentui/react-components"
import { useEffect } from "react"
import type { RunDetails } from "../../../../../../review/model.ts"
import { useSize } from "../../../../../shared/hooks/useSize.ts"
import { useMessageSpace } from "../../../../../shared/state/messageSpace.ts"
import type { Review } from "../../../useReview.ts"
import { ApproveAll } from "./ApproveAll.tsx"
import { useChangeListFooterStyles } from "./ChangeListFooter.styles.ts"
import { ReviewProgress } from "./ReviewProgress.tsx"
import { SelectionActions } from "./SelectionActions.tsx"
import type { CompareActions } from "./useCompareActions.ts"
import type { Selection } from "./useSelection.ts"

export interface ChangeListFooterProps {
  run: RunDetails
  review: Review
  selection: Selection
  actions: CompareActions
}

/** What the list adds above and below its footer. */
const LIST_PADDING = 32

/**
 * How far the review is, and the short way to its end. While stories are selected, this is about them instead. Messages
 * about each decision appear above it.
 */
export function ChangeListFooter({ run, review, selection, actions }: ChangeListFooterProps) {
  const classes = useChangeListFooterStyles()
  const [measure, { height }] = useSize<HTMLDivElement>()

  useEffect(() => {
    useMessageSpace.setState({ taken: height + LIST_PADDING })

    return () => useMessageSpace.setState({ taken: 0 })
  }, [height])

  async function markSelectedFlaky() {
    if (await actions.markFlaky(selection.changes)) {
      selection.clear()
    }
  }

  if (selection.isLoading) {
    return (
      <div ref={measure} className={classes.root}>
        <Spinner size="small" label="Loading selected stories" />
      </div>
    )
  }

  return (
    <div ref={measure} className={classes.root}>
      {selection.changes.length > 0 ? (
        <SelectionActions
          selection={selection}
          review={review}
          onDecide={(verdict) => {
            actions.decideAll(selection.screenshots, verdict)
            selection.clear()
          }}
          onMarkFlaky={() => void markSelectedFlaky()}
        />
      ) : (
        <>
          <ReviewProgress run={run} review={review} />
          {review.isLive && (review.readyCount ?? review.ready.length) > 0 && (
            <ApproveAll review={review} onConfirm={actions.approveAll} />
          )}
        </>
      )}
    </div>
  )
}
