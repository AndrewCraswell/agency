import type { FoundProject } from "../../../../../review/model.ts"
import { PictureSheet } from "../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { StorybookLogo } from "../../../../shared/components/StorybookLogo/StorybookLogo.tsx"
import { teamTint, tintOf } from "../../../../shared/surfaces.ts"
import { useProjectPictureStyles } from "./ProjectPicture.styles.ts"

export interface ProjectPictureProps extends Pick<FoundProject, "project"> {
  /** It gives the project its color. */
  team: FoundProject["teams"][number] | undefined
}

const PICTURE_WIDTH = 52
const PICTURE_HEIGHT = 38
const LOGO_SIZE = 20

/** The clearest picture of a project, or a blank sheet while it has none. */
export function ProjectPicture({ project, team }: ProjectPictureProps) {
  const classes = useProjectPictureStyles()
  const [picture] = project.pictures

  return (
    <span
      aria-hidden
      className={classes.desk}
      style={{ background: team ? teamTint(team.position) : tintOf(project.name) }}
    >
      {picture ? (
        <PictureSheet picture={picture} width={PICTURE_WIDTH} height={PICTURE_HEIGHT} className={classes.sheet} />
      ) : (
        <span className={classes.blank}>
          <StorybookLogo size={LOGO_SIZE} />
        </span>
      )}
    </span>
  )
}
