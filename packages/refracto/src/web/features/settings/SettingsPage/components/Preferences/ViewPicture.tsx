import { mergeClasses } from "@fluentui/react-components"
import { match } from "ts-pattern"
import { Difference } from "../../../../../shared/components/Stage/components/Difference.tsx"
import type { CompareView } from "../../../../../shared/state/preferences.ts"
import { dialogChange } from "../../settingsSamples.ts"
import { PicturePart } from "../PicturePart.tsx"
import { useViewPictureStyles } from "./ViewPicture.styles.ts"

export interface ViewPictureProps {
  view: CompareView
  outlinesChanges: boolean
}

const SENSITIVITY = 85

/** One small change, the way each view shows it. */
export function ViewPicture({ view, outlinesChanges }: ViewPictureProps) {
  const classes = useViewPictureStyles()
  const { before: beforePicture, after: afterPicture, areas, frame } = dialogChange
  const before = { picture: beforePicture, frame }
  const after = { picture: afterPicture, frame, areas: outlinesChanges ? areas : [] }

  return (
    <span className={classes.table}>
      {match(view)
        .with("side", () => (
          <>
            <PicturePart {...before} className={mergeClasses(classes.part, classes.left)} />
            <PicturePart {...after} className={mergeClasses(classes.part, classes.right)} />
          </>
        ))
        .with("slider", () => (
          <>
            <PicturePart {...after} className={classes.part} />
            <PicturePart {...before} className={mergeClasses(classes.part, classes.cut)} />
            <span className={classes.divider}>
              <span className={classes.handle} />
            </span>
          </>
        ))
        .with("overlay", () => (
          <>
            <PicturePart {...before} className={classes.part} />
            <PicturePart {...after} className={mergeClasses(classes.part, classes.faded)} />
          </>
        ))
        .with("difference", () => (
          <PicturePart {...after} className={classes.part}>
            <Difference before={beforePicture} after={afterPicture} frame={frame} sensitivity={SENSITIVITY} />
          </PicturePart>
        ))
        .with("blink", () => (
          <>
            <PicturePart {...before} className={mergeClasses(classes.part, classes.behind)} />
            <span data-blinks className={classes.layer}>
              <PicturePart {...after} className={mergeClasses(classes.part, classes.inFront)} />
            </span>
          </>
        ))
        .exhaustive()}
    </span>
  )
}
