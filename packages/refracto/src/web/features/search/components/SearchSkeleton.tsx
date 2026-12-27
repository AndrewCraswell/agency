import { Skeleton, SkeletonItem } from "@fluentui/react-components"
import { SkeletonLine } from "../../../shared/components/skeletons/SkeletonLine.tsx"
import { useSearchSkeletonStyles } from "./SearchSkeleton.styles.ts"

const WIDTHS = [34, 46, 40, 28]

export function SearchSkeleton() {
  const classes = useSearchSkeletonStyles()

  return (
    <Skeleton aria-label="Searching" className={classes.rows}>
      {WIDTHS.map((width, index) => (
        <span key={width} className={classes.row} style={{ opacity: 1 - index / 5 }}>
          <SkeletonItem className={classes.picture} />
          <span className={classes.words}>
            <SkeletonLine width={`${width}%`} />
            <SkeletonLine width={`${width + 10}%`} height={8} />
          </span>
        </span>
      ))}
    </Skeleton>
  )
}
