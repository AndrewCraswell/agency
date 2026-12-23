import { Button, mergeClasses } from "@fluentui/react-components"
import { EyeOff20Regular } from "@fluentui/react-icons"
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
  onIgnore?: (area: Box) => void
}

const PADDING = 5
/** How far outlines and their buttons can stick out of the sheet. */
const OVERFLOW = 44

export function ChangedAreas({ areas, sheet, scale, startsAt, isFixed, onIgnore }: ChangedAreasProps) {
  const classes = useChangedAreasStyles()
  const cut = startsAt > 0 ? (sheet.width * scale * startsAt) / 100 : -OVERFLOW

  return (
    <span className={mergeClasses(classes.window, startsAt > 0 && classes.cut)} style={{ left: cut }}>
      <span
        className={classes.sheet}
        style={{ left: -cut, top: OVERFLOW, width: sheet.width * scale, height: sheet.height * scale }}
      >
        {areas.map((area, index) => {
          const [left, top, width, height] = area

          return (
            <span
              key={area.join()}
              data-custom="changed area"
              className={mergeClasses(classes.area, isFixed && classes.fixed)}
              style={{
                left: left * scale - PADDING,
                top: top * scale - PADDING,
                width: width * scale + PADDING * 2,
                height: height * scale + PADDING * 2
              }}
            >
              {onIgnore && (
                <Button
                  size="small"
                  icon={<EyeOff20Regular />}
                  aria-label={`Ignore this area${areas.length > 1 ? `, ${index + 1} of ${areas.length}` : ""}`}
                  className={mergeClasses(
                    "ignore-area",
                    classes.ignore,
                    left + width / 2 < sheet.width / 2 ? classes.ignoreLeft : classes.ignoreRight
                  )}
                  onPointerDown={(event) => event.stopPropagation()}
                  onDoubleClick={(event) => event.stopPropagation()}
                  onClick={() => onIgnore(area)}
                >
                  Ignore this area
                </Button>
              )}
            </span>
          )
        })}
      </span>
    </span>
  )
}
