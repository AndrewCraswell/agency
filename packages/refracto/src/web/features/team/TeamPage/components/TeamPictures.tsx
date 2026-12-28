import type { Picture } from "../../../../../review/model.ts"
import { PictureSheet } from "../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { StorybookLogo } from "../../../../shared/components/StorybookLogo/StorybookLogo.tsx"
import { useTeamPicturesStyles } from "./TeamPictures.styles.ts"

export interface TeamPicturesProps {
  pictures: readonly Picture[]
}

const WIDTH = 60
const HEIGHT = 48
const LOGO_SIZE = 28

/** Prints from the team's projects, side by side. */
export function TeamPictures({ pictures }: TeamPicturesProps) {
  const classes = useTeamPicturesStyles()

  return (
    <span aria-hidden className={classes.row}>
      {pictures.map((picture) => (
        <span key={picture.url} className={classes.print} style={{ background: picture.background }}>
          <PictureSheet picture={picture} width={WIDTH} height={HEIGHT} className={classes.picture} />
        </span>
      ))}
      {pictures.length === 0 && (
        <span className={classes.print}>
          <StorybookLogo size={LOGO_SIZE} />
        </span>
      )}
    </span>
  )
}
