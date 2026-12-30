import { mergeClasses } from "@fluentui/react-components"
import { leadShot } from "../../../../review/leadShot.ts"
import type { Box, Change, Picture, Shot } from "../../../../review/model.ts"
import { findCardFrame, placeArea } from "../../frame.ts"
import { useSetting } from "../../hooks/useSetting.ts"
import { usePictureSheetStyles } from "./PictureSheet.styles.ts"
import { SheetImage } from "./SheetImage.tsx"

export interface PictureSheetProps {
  picture: Picture
  before?: Picture | null
  /** What changed. The sheet shows this part of the picture, and outlines it for people who want that. */
  areas?: readonly Box[]
  /** The space it has. The picture keeps its shape inside it. */
  width: number
  height: number
  maxScale?: number
  /** The part of the picture to show. Without it, the sheet picks one that is easy to recognize. */
  frame?: Box
  className?: string
}

/** A story's picture as a sheet of paper. It is decoration: the text beside it says what it shows. */
export function PictureSheet(props: PictureSheetProps) {
  const { picture, before, areas = [], width, height, maxScale = 1, className } = props
  const classes = usePictureSheetStyles()
  const [outlinesChanges] = useSetting("outlinesChanges")
  const frame = props.frame ?? findCardFrame([picture, before], areas)
  const [, , frameWidth, frameHeight] = frame
  const scale = Math.min(maxScale, width / frameWidth, height / frameHeight)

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
    >
      <SheetImage picture={picture} frame={frame} shownWidth={picture.width * scale} />
      {outlinesChanges &&
        areas.map((area) => <span key={area.join()} className={classes.area} style={placeArea(area, frame)} />)}
    </span>
  )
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
