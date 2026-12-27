import { mergeClasses } from "@fluentui/react-components"
import type { Picture } from "../../../../review/model.ts"
import { PictureSpread } from "../../../shared/components/PictureSpread/PictureSpread.tsx"
import { StorybookLogo } from "../../../shared/components/StorybookLogo/StorybookLogo.tsx"
import { useProjectPicturesStyles } from "./ProjectPictures.styles.ts"

export interface ProjectPicturesProps {
  pictures: readonly Picture[]
}

/** The first picture lies on top of the others. */
const PLACES = [
  { left: "48%", top: "62%", width: 168, height: 72, maxWidth: "50%", rotation: 0 },
  { left: "26%", top: "38%", width: 140, height: 66, maxWidth: "42%", rotation: 0 },
  { left: "77%", top: "42%", width: 120, height: 70, maxWidth: "36%", rotation: 0 }
]

const LOGO_SIZE = 36

/** A project's pictures on its desk, or blank sheets while it has none. */
export function ProjectPictures({ pictures }: ProjectPicturesProps) {
  const classes = useProjectPicturesStyles()

  if (pictures.length > 0) {
    return <PictureSpread sheets={pictures.map((picture) => ({ picture }))} places={PLACES} />
  }

  return (
    <span aria-hidden className={classes.sheets}>
      {PLACES.map(({ left, top, width, height, maxWidth }, index) => (
        <span
          key={left}
          className={mergeClasses(classes.sheet, index > 0 && classes.lower)}
          style={{ left, top, width, height, maxWidth, zIndex: PLACES.length - index }}
        >
          {index === 0 && <StorybookLogo size={LOGO_SIZE} />}
        </span>
      ))}
    </span>
  )
}
