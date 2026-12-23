import { Skeleton, SkeletonItem } from "@fluentui/react-components"
import { SkeletonLine } from "./SkeletonLine.tsx"
import { useSkeletonStyles } from "./skeletons.styles.ts"
import { fadeOut, pickWidth, range } from "./skeletons.utils.ts"

export interface ListSkeletonProps {
  label?: string
  count?: number
}

/** Stands in for a list of pictures with their names. */
export function ListSkeleton({ label = "Loading stories", count = 9 }: ListSkeletonProps) {
  const classes = useSkeletonStyles()

  return (
    <Skeleton aria-label={label} className={classes.list}>
      {range(count).map((index) => (
        <span key={index} className={classes.listItem} style={{ opacity: fadeOut(index, count) }}>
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
