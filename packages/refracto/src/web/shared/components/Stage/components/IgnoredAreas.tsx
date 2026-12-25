import type { Box } from "../../../../../review/model.ts"
import { useIgnoredAreasStyles } from "./IgnoredAreas.styles.ts"

export interface IgnoredAreasProps {
  areas: readonly Box[]
  /** The part of the picture that the sheet shows. */
  frame: Box
  scale: number
}

/** Stripes where the elements were that a comparison leaves out. */
export function IgnoredAreas({ areas, frame: [frameLeft, frameTop], scale }: IgnoredAreasProps) {
  const classes = useIgnoredAreasStyles()

  return areas.map(([left, top, width, height]) => (
    <span
      key={[left, top, width, height].join()}
      data-custom="ignored area"
      className={classes.area}
      style={{
        left: (left - frameLeft) * scale,
        top: (top - frameTop) * scale,
        width: width * scale,
        height: height * scale
      }}
    />
  ))
}
