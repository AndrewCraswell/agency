import type { Picture } from "../../../../../review/model.ts"
import { Desk } from "../../../../shared/components/Desk/Desk.tsx"
import { PictureSheet } from "../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { StorybookLogo } from "../../../../shared/components/StorybookLogo/StorybookLogo.tsx"
import { useTeamRowsStyles } from "./teamRows.styles.ts"

export interface ProjectPictureProps {
  name: string
  picture: Picture | null
  tint: string
}

const HEIGHT = 52
const SHEET_WIDTH = 56
const SHEET_HEIGHT = 36
const LOGO_SIZE = 20

/** A project's clearest picture, small enough for a row. */
export function ProjectPicture({ name, picture, tint }: ProjectPictureProps) {
  const classes = useTeamRowsStyles()

  return (
    <Desk kind={name} tint={tint} height={HEIGHT} className={classes.picture}>
      {picture ? (
        <PictureSheet picture={picture} width={SHEET_WIDTH} height={SHEET_HEIGHT} />
      ) : (
        <StorybookLogo size={LOGO_SIZE} />
      )}
    </Desk>
  )
}
