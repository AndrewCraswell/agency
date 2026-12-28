import { Skeleton, SkeletonItem } from "@fluentui/react-components"
import { roundPlaceholder } from "../../geometry.ts"
import { useFolderRowsSkeletonStyles } from "./FolderRowsSkeleton.styles.ts"
import { SkeletonLine } from "./SkeletonLine.tsx"
import { fadeOut, pickWidth, range } from "./skeletons.utils.ts"

const ROW_COUNT = 10

export interface FolderRowsSkeletonProps {
  label: string
}

/** Stands in for a list of repositories or folders. */
export function FolderRowsSkeleton({ label }: FolderRowsSkeletonProps) {
  const classes = useFolderRowsSkeletonStyles()

  return (
    <Skeleton aria-label={label} className={classes.rows}>
      {range(ROW_COUNT).map((index) => (
        <div key={index} className={classes.row} style={{ opacity: fadeOut(index, ROW_COUNT) }}>
          <SkeletonItem {...roundPlaceholder} size={20} />
          <span className={classes.name}>
            <SkeletonLine width={pickWidth([32, 44, 26, 38], index)} height={16} />
          </span>
          <span className={classes.end}>
            <SkeletonLine width="100%" />
          </span>
        </div>
      ))}
    </Skeleton>
  )
}
