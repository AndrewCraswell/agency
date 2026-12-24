import type { ReactNode } from "react"
import type { Point, Size } from "../Stage.utils.ts"
import { useMagnifierStyles } from "./Magnifier.styles.ts"

export interface MagnifierProps {
  /** Where the pointer is in the pane, in pixels. */
  point: Point
  /** Where the sheet is in the pane, in pixels. */
  sheet: Point & Size
  /** The width and height of the lens. */
  size: number
  /** How much larger the lens shows the sheet than the pane does. */
  enlargement: number
  background: string
  /** The sheet, drawn at the size that the lens shows. */
  children: ReactNode
}

/** Shows exactly what is under the pointer, large. */
export function Magnifier({ point, sheet, size, enlargement, background, children }: MagnifierProps) {
  const classes = useMagnifierStyles()
  const middle = size / 2

  return (
    <span
      aria-hidden
      data-custom="magnifier"
      className={classes.lens}
      style={{ left: point.x - middle, top: point.y - middle, width: size, height: size }}
    >
      <span
        className={classes.sheet}
        style={{
          left: middle - (point.x - sheet.x) * enlargement,
          top: middle - (point.y - sheet.y) * enlargement,
          width: sheet.width * enlargement,
          height: sheet.height * enlargement,
          background
        }}
      >
        {children}
      </span>
    </span>
  )
}
