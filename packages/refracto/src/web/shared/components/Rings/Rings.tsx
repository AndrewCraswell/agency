import { Badge, mergeClasses } from "@fluentui/react-components"
import { maxBy, minBy } from "es-toolkit"
import type { ReactNode } from "react"
import type { Ring } from "../../../../review/model.ts"
import { useRingsStyles } from "./Rings.styles.ts"

/** What to point at on a picture, and what people get there. */
export interface Evidence {
  rings: readonly Ring[]
  note?: ReactNode
  tone: "bad" | "good"
  /** Draw it at the exact size, for when the size itself is the issue. */
  isExact?: boolean
}

export interface RingsProps extends Evidence {
  /** How large the picture is shown. */
  scale: number
  /** The lowest that the note can start, in pixels. */
  maxTop?: number
}

const PADDING = 5
const NOTE_GAP = 16

/** Shows where an issue is, with a number or a heading level when the order matters, and pins a note under it. */
export function Rings({ rings, note, tone, isExact = false, scale, maxTop = Infinity }: RingsProps) {
  const classes = useRingsStyles()
  const padding = isExact ? 0 : PADDING
  const lowest = maxBy([...rings], ({ box: [, top, , height] }) => top + height)
  const first = minBy([...rings], ({ box: [left] }) => left)
  const last = maxBy([...rings], ({ box: [left, , width] }) => left + width)

  if (!lowest || !first || !last) {
    return null
  }

  const middle = (first.box[0] + last.box[0] + last.box[2]) / 2
  const bottom = lowest.box[1] + lowest.box[3]

  return (
    <span className={tone === "good" ? classes.good : classes.bad}>
      {rings.map(({ box: [left, top, width, height] }) => (
        <span
          key={`${left},${top},${width},${height}`}
          data-custom="issue ring"
          className={mergeClasses(classes.ring, isExact && classes.exact)}
          style={{
            left: left * scale - padding,
            top: top * scale - padding,
            width: width * scale + padding * 2,
            height: height * scale + padding * 2
          }}
        />
      ))}
      {rings.map(
        ({ box: [left, top, , height], label }) =>
          label && (
            <Badge
              key={`${left},${top}`}
              size="large"
              className={classes.label}
              style={{ right: `calc(100% - ${left * scale - 1}px)`, top: (top + height / 2) * scale }}
            >
              {label}
            </Badge>
          )
      )}
      {note && (
        <span
          className={classes.note}
          style={{ left: middle * scale, top: Math.min(bottom * scale + NOTE_GAP, maxTop) }}
        >
          {note}
        </span>
      )}
    </span>
  )
}
