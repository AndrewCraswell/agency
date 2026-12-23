import type { Box, Picture } from "../../../../../review/model.ts"
import type { Spot } from "../Stage.types.ts"
import { useMagnifierStyles } from "./Magnifier.styles.ts"
import { StageImage } from "./StageImage.tsx"

export interface MagnifierProps {
  spot: Spot
  /** The part of the pictures that the sheet shows. */
  frame: Box
  scale: number
  /** The picture on its left half, and the one on its right half. With only one, that one fills it. */
  left: Picture | null
  right: Picture | null
}

const RADIUS = 92
const SMALLEST_SCALE = 4
const ENLARGEMENT = 2.4

/** Shows the pixels under the pointer, large. */
export function Magnifier({ spot, frame, scale, left, right }: MagnifierProps) {
  const classes = useMagnifierStyles()
  const enlarged = Math.max(SMALLEST_SCALE, scale * ENLARGEMENT)
  const x = spot.x * frame[2]
  const y = spot.y * frame[3]
  const isSplit = Boolean(left && right)
  const renderSide = (picture: Picture | null, clipPath: string) =>
    picture && (
      <span
        className={classes.side}
        style={{ background: picture.background, clipPath: isSplit ? clipPath : undefined }}
      >
        <span className={classes.picture} style={{ left: RADIUS - x * enlarged, top: RADIUS - y * enlarged }}>
          <StageImage picture={picture} frame={frame} scale={enlarged} alt="" />
        </span>
      </span>
    )

  return (
    <span
      aria-hidden
      data-custom="magnifier"
      className={classes.lens}
      style={{ left: x * scale - RADIUS, top: y * scale - RADIUS }}
    >
      {renderSide(left, "inset(0 50% 0 0)")}
      {renderSide(right, "inset(0 0 0 50%)")}
      {isSplit && <span className={classes.divider} />}
    </span>
  )
}
