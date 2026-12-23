import { Skeleton, SkeletonItem } from "@fluentui/react-components"
import { SkeletonLine } from "./SkeletonLine.tsx"
import { useSkeletonStyles } from "./skeletons.styles.ts"
import { fadeOut, pickWidth, range } from "./skeletons.utils.ts"

const COUNT = 9

/** Stands in for the list beside a comparison. */
export function ListSkeleton() {
  const classes = useSkeletonStyles()

  return (
    <Skeleton aria-label="Loading stories" className={classes.list}>
      {range(COUNT).map((index) => (
        <span key={index} className={classes.listItem} style={{ opacity: fadeOut(index, COUNT) }}>
          <SkeletonItem className={classes.listPicture} />
          <span className={classes.listText}>
            <SkeletonLine width={pickWidth([72, 58, 80, 64], index)} />
            <SkeletonLine width="45%" />
          </span>
        </span>
      ))}
    </Skeleton>
  )
}
