import { Body1Strong, Button } from "@fluentui/react-components"
import { Checkmark20Regular } from "@fluentui/react-icons"
import type { Change, RunDetails } from "../../../../../../../review/model.ts"
import { Hint } from "../../../../../../shared/components/Hint/Hint.tsx"
import { Quiet } from "../../../../../../shared/components/Quiet/Quiet.tsx"
import { Thumbnail } from "../../../../../../shared/components/Thumbnail/Thumbnail.tsx"
import { useNotify } from "../../../../../../shared/hooks/useNotify.tsx"
import { leadShot } from "../../../../../../shared/state/review.ts"
import type { Review } from "../../../../useReview.ts"
import { useSimilarChangesStyles } from "./SimilarChanges.styles.ts"

export interface SimilarChangesProps {
  run: RunDetails
  change: Change
  review: Review
  onOpenChange: (change: Change) => void
}

const MOST_PICTURES = 4
/** They follow from other changes, so they don't say whether two stories changed in the same way. */
const RESULTING_PROPERTIES = new Set(["Height", "Width"])

/** Other stories whose style changes are all part of this one's, so people can approve them together. */
export function SimilarChanges({ run, change, review, onOpenChange }: SimilarChangesProps) {
  const classes = useSimilarChangesStyles()
  const notify = useNotify()
  const own = describeStyles(change)
  const canHaveSimilar =
    review.isLive && run.unit === "story" && change.status === "changed" && own.length > 0 && review.isWaiting(change)
  const similar = canHaveSimilar
    ? review.ready.filter((other) => {
        const styles = describeStyles(other)

        return (
          other.id !== change.id &&
          other.status === "changed" &&
          styles.length > 0 &&
          styles.every((style) => own.includes(style))
        )
      })
    : []

  if (similar.length === 0) {
    return null
  }

  return (
    <section className={classes.root}>
      <Body1Strong as="h3" className={classes.heading}>
        Same change elsewhere
      </Body1Strong>
      <span className={classes.pictures}>
        {similar.slice(0, MOST_PICTURES).map((other) => (
          <Hint key={other.id} label={`${other.title} ${other.subtitle}`}>
            <Button appearance="transparent" className={classes.picture} onClick={() => onOpenChange(other)}>
              <Thumbnail picture={leadShot(other)?.after ?? null} kind={other.kind} />
            </Button>
          </Hint>
        ))}
      </span>
      {similar.length > MOST_PICTURES && (
        <Quiet className={classes.more}>and {similar.length - MOST_PICTURES} more</Quiet>
      )}
      {!review.findBlock(change) && (
        <Button
          icon={<Checkmark20Regular />}
          onClick={() =>
            notify({ title: "Approved together", onUndo: review.decide([change, ...similar], "approved") })
          }
        >
          Approve together
        </Button>
      )}
    </section>
  )
}

function describeStyles(change: Change): readonly string[] {
  const styles = leadShot(change)?.styles ?? []

  return styles
    .filter(({ property }) => !RESULTING_PROPERTIES.has(property))
    .map(({ property, from, to }) => `${property} ${from} ${to}`)
}
