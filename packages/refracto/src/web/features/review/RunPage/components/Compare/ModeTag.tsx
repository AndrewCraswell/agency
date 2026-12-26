import { Tag } from "@fluentui/react-components"
import type { Shot } from "../../../../../../review/model.ts"
import { useModeTagStyles } from "./ModeTag.styles.ts"

export interface ModeTagProps {
  shot: Shot
}

/** Says which mode the pictures show. */
export function ModeTag({ shot }: ModeTagProps) {
  const classes = useModeTagStyles()

  return (
    <Tag size="extra-small" className={classes.root}>
      {shot.modeName}
    </Tag>
  )
}
