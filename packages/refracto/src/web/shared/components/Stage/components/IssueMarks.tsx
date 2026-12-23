import { Badge, mergeClasses } from "@fluentui/react-components"
import type { Mark } from "../Stage.types.ts"
import { useIssueMarksStyles } from "./IssueMarks.styles.ts"

export interface IssueMarksProps {
  marks: readonly Mark[]
  scale: number
}

const PADDING = 4

/** Numbers each issue on the picture, to match the list beside it. */
export function IssueMarks({ marks, scale }: IssueMarksProps) {
  const classes = useIssueMarksStyles()

  return marks.flatMap(({ number, color, isActive, boxes }) =>
    boxes.map(([left, top, width, height]) => (
      <span
        key={`${number} ${left},${top},${width},${height}`}
        className={mergeClasses(classes.mark, isActive && classes.active)}
        style={{
          left: left * scale - PADDING,
          top: top * scale - PADDING,
          width: width * scale + PADDING * 2,
          height: height * scale + PADDING * 2,
          color
        }}
      >
        <Badge className={classes.number} style={{ background: color }}>
          {number}
        </Badge>
      </span>
    ))
  )
}
