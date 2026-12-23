import { mergeClasses } from "@fluentui/react-components"
import type { ReactNode } from "react"
import type { Box, Picture } from "../../../../../review/model.ts"
import { SheetImage } from "../../../../shared/components/PictureSheet/SheetImage.tsx"
import { placeArea } from "../../../../shared/frame.ts"
import { usePicturePartStyles } from "./PicturePart.styles.ts"

export interface PicturePartProps {
  picture: Picture
  /** The part of the picture to show. */
  frame: Box
  areas?: readonly Box[]
  className?: string
  /** Something to draw in place of the picture. */
  children?: ReactNode
}

/** Part of a picture, as wide as the space that it gets. */
export function PicturePart({ picture, frame, areas = [], className, children }: PicturePartProps) {
  const classes = usePicturePartStyles()
  const [, , width, height] = frame

  return (
    <span
      className={mergeClasses(classes.part, className)}
      style={{ aspectRatio: `${width} / ${height}`, background: picture.background }}
    >
      {children ?? <SheetImage picture={picture} frame={frame} />}
      {areas.map((area) => (
        <span key={area.join()} className={classes.area} style={placeArea(area, frame, 2)} />
      ))}
    </span>
  )
}
