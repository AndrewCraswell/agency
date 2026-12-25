import { mergeClasses } from "@fluentui/react-components"
import type { Box } from "../../../../../review/model.ts"
import type { Size } from "../Stage.utils.ts"
import { useChangedAreasStyles } from "./ChangedAreas.styles.ts"

export interface ChangedAreasProps {
  areas: readonly Box[]
  sheet: Size
  scale: number
  /** Where the changed picture starts, as a percentage of the sheet's width. */
  startsAt: number
  /** Whether the outlines show a fix instead of a change. */
  isFixed: boolean
}

const PADDING = 5

/** How far outlines can stick out of the sheet. */
const OVERFLOW = 8

export function ChangedAreas({ areas, sheet, scale, startsAt, isFixed }: ChangedAreasProps) {
  const classes = useChangedAreasStyles()
  const cut = startsAt > 0 ? (sheet.width * scale * startsAt) / 100 : -OVERFLOW

  return (
    <span className={mergeClasses(classes.window, startsAt > 0 && classes.cut)} style={{ left: cut }}>
      <span
        className={classes.sheet}
        style={{ left: -cut, top: OVERFLOW, width: sheet.width * scale, height: sheet.height * scale }}
      >
        {areas.map(([left, top, width, height]) => (
          <span
            key={[left, top, width, height].join()}
            data-custom="changed area"
            className={mergeClasses(classes.area, isFixed && classes.fixed)}
            style={{
              left: left * scale - PADDING,
              top: top * scale - PADDING,
              width: width * scale + PADDING * 2,
              height: height * scale + PADDING * 2
            }}
          />
        ))}
      </span>
    </span>
  )
}
