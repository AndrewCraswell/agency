import { mergeClasses, Tag } from "@fluentui/react-components"
import type { Box } from "../../../../../review/model.ts"
import { usePartBoxStyles } from "./PartBox.styles.ts"

export interface PartBoxProps {
  box: Box
  scale: number
  name?: string
  /** For an area that someone drew, instead of a part of the story. */
  isDashed?: boolean
}

const GAP = 3

/** Shows what a comment is about: the part below the pointer, or an area that someone marked. */
export function PartBox({ box, scale, name, isDashed = false }: PartBoxProps) {
  const classes = usePartBoxStyles()
  const [left, top, width, height] = box

  return (
    <span
      aria-hidden
      data-custom="part"
      className={mergeClasses(classes.box, isDashed && classes.dashed)}
      style={{
        left: left * scale - GAP,
        top: top * scale - GAP,
        width: width * scale + GAP * 2,
        height: height * scale + GAP * 2
      }}
    >
      {name && (
        <Tag size="extra-small" className={classes.name}>
          {name}
        </Tag>
      )}
    </span>
  )
}
