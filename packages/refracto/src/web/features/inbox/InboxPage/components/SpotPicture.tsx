import type { Change, CommentPlace, Conversation } from "../../../../../review/model.ts"
import { PictureSheet, sheetOf } from "../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { Pin } from "../../../../shared/components/Pin/Pin.tsx"
import { findCardFrame, findFrame } from "../../../../shared/frame.ts"
import { useSize } from "../../../../shared/hooks/useSize.ts"
import { leadShot } from "../../../../shared/state/review.ts"
import { useLightTableStyles } from "./lightTable.styles.ts"
import { useSpotPictureStyles } from "./SpotPicture.styles.ts"

export interface SpotPictureProps {
  change: Change
  conversation: Conversation
  place: CommentPlace
}

const LARGEST_SCALE = 3

/** Space for the pin, which can stick out of the picture. */
const SIDE_SPACE = 72
const TOP_SPACE = 96

/** One picture with everything that changed in it, and the spot that a conversation is about. */
export function SpotPicture({ change, conversation, place }: SpotPictureProps) {
  const tableClasses = useLightTableStyles()
  const classes = useSpotPictureStyles()
  const [ref, { width, height }] = useSize<HTMLDivElement>()
  const shot = change.shots.find(({ id }) => id === place.shotId) ?? leadShot(change)
  const sheet = shot && sheetOf(shot)

  if (!sheet) {
    return null
  }

  const [, , wholeWidth, wholeHeight] = findFrame([shot.after, shot.before], true)
  const x = place.x * wholeWidth
  const y = place.y * wholeHeight
  // A long page shows the part that people are talking about.
  const frame = findCardFrame([sheet.picture], [[x, y, 0, 0]])
  const [left, top, frameWidth, frameHeight] = frame
  const scale = Math.min(LARGEST_SCALE, (width - SIDE_SPACE) / frameWidth, (height - TOP_SPACE) / frameHeight)
  const pinLeft = (x - left) * scale
  const isTurned = (width - frameWidth * scale) / 2 + pinLeft > width - SIDE_SPACE

  return (
    <div
      ref={ref}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- The picture has outlines and a pin on it.
      role="img"
      aria-label={`${change.title} ${change.subtitle}`}
      className={tableClasses.table}
    >
      {scale > 0 && (
        <span className={classes.place}>
          <PictureSheet
            {...sheet}
            frame={frame}
            width={frameWidth * scale}
            height={frameHeight * scale}
            maxScale={LARGEST_SCALE}
            className={classes.sheet}
          />
          <span
            className={classes.pin}
            style={{
              left: pinLeft,
              top: (y - top) * scale,
              transform: `translate(${isTurned ? "-100%" : "0"}, -100%)`
            }}
          >
            <Pin isOpen conversations={[conversation]} isTurned={isTurned} />
          </span>
        </span>
      )}
    </div>
  )
}
