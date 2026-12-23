import type { Change } from "../../../../../../review/model.ts"
import { MissingPicture } from "../../../../../shared/components/MissingPicture/MissingPicture.tsx"
import { PictureSheet, sheetOf } from "../../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { Pin } from "../../../../../shared/components/Pin/Pin.tsx"
import { leadShot, type ReviewGroupId } from "../../../../../shared/state/review.ts"
import type { Review } from "../../../useReview.ts"
import { CardStatus } from "./CardStatus.tsx"
import { useChangeCardStyles } from "./ChangeCard.styles.ts"
import { cardSizes } from "./ChangeCard.utils.ts"
import { ExampleFan } from "./ExampleFan.tsx"
import { ReviewCard, type CardSelection } from "./ReviewCard.tsx"

export interface ChangeCardProps {
  change: Change
  group: ReviewGroupId
  review: Review
  /** Whether people can select it, and did. Null once it has a decision. */
  selection: CardSelection | null
  /** While something is selected, every card shows its checkbox. */
  isSelecting: boolean
  onOpen: () => void
}

const WIDE_HEIGHT = 208
const DESK_PADDING = { width: 48, height: 36 }
const LARGEST_SCALE = 1.25

export function ChangeCard({ change, group, review, selection, isSelecting, onOpen }: ChangeCardProps) {
  const classes = useChangeCardStyles()
  const { title, subtitle, kind, spread } = change
  const name = `${title} ${subtitle}`
  const isWide = spread !== null
  const { width, height } = cardSizes[group]
  const shot = leadShot(change)
  const sheet = shot && sheetOf(shot)
  const open = review.conversationsOf(change).filter(({ resolved }) => !resolved)

  return (
    <ReviewCard
      label={name}
      selectLabel={`Select ${name}`}
      title={title}
      subtitle={spread ? `${subtitle}, ${spread}` : subtitle}
      kind={kind}
      height={isWide ? WIDE_HEIGHT : height}
      selection={selection}
      isSelecting={isSelecting}
      isSmall={group === "done"}
      end={<CardStatus change={change} review={review} />}
      onOpen={onOpen}
    >
      {isWide && <ExampleFan shots={change.shots} />}
      {!isWide && !sheet && <MissingPicture />}
      {!isWide && sheet && (
        <PictureSheet
          {...sheet}
          width={width - DESK_PADDING.width}
          height={height - DESK_PADDING.height}
          maxScale={LARGEST_SCALE}
          canWipe
        />
      )}
      {open.length > 0 && (
        <span className={classes.pin}>
          <Pin conversations={open} />
        </span>
      )}
    </ReviewCard>
  )
}
