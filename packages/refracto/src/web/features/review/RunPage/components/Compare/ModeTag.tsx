import { Tag } from "@fluentui/react-components"
import type { Shot } from "../../../../../../review/model.ts"
import { splitMode } from "../../../../../shared/modes.ts"
import { useModeTagStyles } from "./ModeTag.styles.ts"

export interface ModeTagProps {
  shots: readonly Shot[]
  current: Shot
}

/** Says which mode the pictures show. The screen size only shows when the story has the same theme in another one. */
export function ModeTag({ shots, current }: ModeTagProps) {
  const classes = useModeTagStyles()
  const { theme } = splitMode(current)
  const isAmbiguous = shots.some((shot) => shot.id !== current.id && splitMode(shot).theme === theme)

  return (
    <Tag size="extra-small" className={classes.root}>
      {isAmbiguous ? current.label : theme}
    </Tag>
  )
}
