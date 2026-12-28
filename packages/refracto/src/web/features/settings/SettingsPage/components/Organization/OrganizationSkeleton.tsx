import { Skeleton } from "@fluentui/react-components"
import { SkeletonLine } from "../../../../../shared/components/skeletons/SkeletonLine.tsx"
import { range } from "../../../../../shared/components/skeletons/skeletons.utils.ts"
import { SettingRows } from "../SettingRows.tsx"
import { useOrganizationSkeletonStyles } from "./OrganizationSkeleton.styles.ts"

/** How many rows each card has. */
const CARDS = [2, 3]

export function OrganizationSkeleton() {
  const classes = useOrganizationSkeletonStyles()

  return (
    <Skeleton aria-label="Loading settings" className={classes.cards}>
      {CARDS.map((rowCount) => (
        <SettingRows key={rowCount}>
          {range(rowCount).map((index) => (
            <div key={index} className={classes.row}>
              <span className={classes.words}>
                <SkeletonLine width="140px" height={16} />
                <SkeletonLine width="220px" height={12} />
              </span>
              <SkeletonLine width="96px" height={32} />
            </div>
          ))}
        </SettingRows>
      ))}
    </Skeleton>
  )
}
