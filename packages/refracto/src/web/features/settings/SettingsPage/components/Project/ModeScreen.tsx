import { mergeClasses } from "@fluentui/react-components"
import type { ProjectMode } from "../../../../../../review/model.ts"
import { PicturePart } from "../PicturePart.tsx"
import { fitStory, PHONE_WIDTH } from "./fitStory.ts"
import { useModeScreenStyles } from "./ModeScreen.styles.ts"

export interface ModeScreenProps {
  mode: ProjectMode
}

const WIDEST = 168
const HIGHEST = 116

/** A screen in its real shape, with a real story on it. */
export function ModeScreen({ mode }: ModeScreenProps) {
  const classes = useModeScreenStyles()
  const { width, height, picture } = mode
  const isUpright = height > width
  const fit = picture && fitStory(mode, picture)

  return (
    <span
      className={mergeClasses(
        classes.screen,
        isUpright && classes.upright,
        isUpright && !fit?.coversScreen && classes.spaceAbove,
        width < PHONE_WIDTH && classes.phone
      )}
      style={{
        width: Math.min(WIDEST, (HIGHEST * width) / height),
        aspectRatio: `${width} / ${height}`,
        background: picture?.background
      }}
    >
      {picture && fit && (
        <span style={{ width: `${fit.share}%` }}>
          <PicturePart picture={picture} frame={fit.frame} />
        </span>
      )}
    </span>
  )
}
