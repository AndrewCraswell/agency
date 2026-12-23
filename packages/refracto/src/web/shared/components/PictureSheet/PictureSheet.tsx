import { mergeClasses } from "@fluentui/react-components"
import { useState, type CSSProperties, type PointerEvent } from "react"
import type { Box, Change, Picture, Shot } from "../../../../review/model.ts"
import { findCardFrame, moveInto } from "../../frame.ts"
import { leadShot } from "../../state/review.ts"
import { usePictureSheetStyles } from "./PictureSheet.styles.ts"
import { SheetImage } from "./SheetImage.tsx"

export interface PictureSheetProps {
  picture: Picture
  before?: Picture | null
  areas?: readonly Box[]
  /** The space it has. The picture keeps its shape inside it. */
  width: number
  height: number
  maxScale?: number
  /** Pointing at the picture wipes between before and after. */
  canWipe?: boolean
  /** The part of the picture to show. Without it, the sheet picks one that is easy to recognize. */
  frame?: Box
  className?: string
}

/** A story's picture as a sheet of paper. It is decoration: the text beside it says what it shows. */
export function PictureSheet(props: PictureSheetProps) {
  const { picture, before, areas = [], width, height, maxScale = 1, canWipe = false, className } = props
  const classes = usePictureSheetStyles()
  const [wipe, setWipe] = useState<number | null>(null)
  const frame = props.frame ?? findCardFrame([picture, before], areas)
  const [, , frameWidth, frameHeight] = frame
  const scale = Math.min(maxScale, width / frameWidth, height / frameHeight)

  function handlePointerMove(event: PointerEvent<HTMLElement>) {
    const { left, width: shownWidth } = event.currentTarget.getBoundingClientRect()
    setWipe(Math.max(0, Math.min(100, (100 * (event.clientX - left)) / shownWidth)))
  }

  return (
    <span
      aria-hidden
      data-custom="picture"
      className={mergeClasses(classes.sheet, className)}
      style={{
        width: frameWidth * scale,
        aspectRatio: `${frameWidth} / ${frameHeight}`,
        background: picture.background
      }}
      onPointerMove={canWipe && before ? handlePointerMove : undefined}
      onPointerLeave={() => setWipe(null)}
    >
      <SheetImage picture={picture} frame={frame} />
      {wipe === null &&
        areas.map((area) => <span key={area.join()} className={classes.area} style={placeArea(area, frame)} />)}
      {wipe !== null && before && (
        <>
          <span
            className={classes.before}
            style={{ background: before.background, clipPath: `inset(0 ${100 - wipe}% 0 0)` }}
          >
            <SheetImage picture={before} frame={frame} />
          </span>
          <span className={classes.divider} style={{ left: `calc(${wipe}% - 1px)` }} />
        </>
      )}
    </span>
  )
}

function placeArea(area: Box, frame: Box): CSSProperties {
  const [left, top, width, height] = moveInto(frame, area)
  const [, , frameWidth, frameHeight] = frame

  return {
    left: `calc(${(100 * left) / frameWidth}% - 3px)`,
    top: `calc(${(100 * top) / frameHeight}% - 3px)`,
    width: `calc(${(100 * width) / frameWidth}% + 6px)`,
    height: `calc(${(100 * height) / frameHeight}% + 6px)`
  }
}

/** What a sheet shows for one comparison. Returns null when the story has no picture at all. */
export function sheetOf({ after, before, areas, isChanged }: Shot) {
  const picture = after ?? before

  return picture && { picture, before: after ? before : null, areas: isChanged && after ? areas : [] }
}

/** The clearest sheet of each change that has a picture. */
export function sheetsOf(changes: readonly Change[]) {
  return changes.flatMap((change) => {
    const shot = leadShot(change)

    return (shot && sheetOf(shot)) ?? []
  })
}
