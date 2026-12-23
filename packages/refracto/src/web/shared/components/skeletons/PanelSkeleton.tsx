import { Skeleton, SkeletonItem } from "@fluentui/react-components"
import { SkeletonLine } from "./SkeletonLine.tsx"
import { useSkeletonStyles } from "./skeletons.styles.ts"
import { fadeOut, range } from "./skeletons.utils.ts"

const PICTURE_COUNT = 6
const TEXT_COUNT = 4

/** Stands in for the details beside a comparison. */
export function PanelSkeleton() {
  const classes = useSkeletonStyles()

  return (
    <Skeleton aria-label="Loading details" className={classes.panel}>
      <div className={classes.panelPictures}>
        {range(PICTURE_COUNT).map((index) => (
          <SkeletonItem key={index} className={classes.panelPicture} />
        ))}
      </div>
      <SkeletonLine width="70%" height={16} />
      {range(TEXT_COUNT).map((index) => (
        <div key={index} className={classes.panelText} style={{ opacity: fadeOut(index, TEXT_COUNT) }}>
          <SkeletonLine width="50%" />
          <SkeletonLine width="35%" />
        </div>
      ))}
    </Skeleton>
  )
}
