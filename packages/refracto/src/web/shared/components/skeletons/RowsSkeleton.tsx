import { Skeleton, SkeletonItem } from "@fluentui/react-components"
import { roundPlaceholder } from "../../geometry.ts"
import { SkeletonLine } from "./SkeletonLine.tsx"
import { useSkeletonStyles } from "./skeletons.styles.ts"
import { fadeOut, pickWidth, range } from "./skeletons.utils.ts"

export interface RowsSkeletonProps {
  label: string
  count?: number
}

export function RowsSkeleton({ label, count = 6 }: RowsSkeletonProps) {
  const classes = useSkeletonStyles()

  return (
    <Skeleton aria-label={label}>
      {range(count).map((index) => (
        <div key={index} className={classes.row} style={{ opacity: fadeOut(index, count) }}>
          <SkeletonItem className={classes.rowPicture} />
          <span className={classes.rowTitle}>
            <SkeletonLine width={pickWidth([52, 40, 60, 46], index)} height={16} />
            <SkeletonLine width={pickWidth([34, 28, 40], index)} />
          </span>
          <span className={classes.rowStatus}>
            <SkeletonLine width="60%" />
          </span>
          <SkeletonItem {...roundPlaceholder} size={28} />
          <span className={classes.rowEnd}>
            <SkeletonLine width="70%" />
          </span>
        </div>
      ))}
    </Skeleton>
  )
}
