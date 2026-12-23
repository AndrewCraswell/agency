import type { Picture } from "../../../../review/model.ts"
import { tintOf } from "../../surfaces.ts"
import { MissingPicture } from "../MissingPicture/MissingPicture.tsx"
import { PictureSheet } from "../PictureSheet/PictureSheet.tsx"
import { useThumbnailStyles } from "./Thumbnail.styles.ts"

export interface ThumbnailProps {
  picture: Picture | null
  kind: string
  width?: number
  height?: number
}

const PADDING = 4
const ICON_SHARE = 0.42

export function Thumbnail({ picture, kind, width = 64, height = 48 }: ThumbnailProps) {
  const classes = useThumbnailStyles()

  return (
    <span className={classes.frame} style={{ width, height, background: tintOf(kind) }}>
      {picture ? (
        <PictureSheet
          picture={picture}
          width={width - PADDING * 2}
          height={height - PADDING * 2}
          className={classes.sheet}
        />
      ) : (
        <MissingPicture size={height * ICON_SHARE} />
      )}
    </span>
  )
}
