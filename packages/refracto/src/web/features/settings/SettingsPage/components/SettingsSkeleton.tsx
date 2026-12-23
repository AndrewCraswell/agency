import { Skeleton, SkeletonItem } from "@fluentui/react-components"
import { SkeletonLine } from "../../../../shared/components/skeletons/SkeletonLine.tsx"
import { range } from "../../../../shared/components/skeletons/skeletons.utils.ts"
import { useSettingsSkeletonStyles } from "./SettingsSkeleton.styles.ts"

export interface SettingsSkeletonProps {
  /** How many cards the first section has. */
  cardCount: number
}

/** The shape of a page with cards on top and rows below them. */
export function SettingsSkeleton({ cardCount }: SettingsSkeletonProps) {
  const classes = useSettingsSkeletonStyles()

  return (
    <Skeleton aria-label="Loading settings" className={classes.sections}>
      <div className={classes.section}>
        <SkeletonLine width="180px" height={20} />
        <div className={classes.cards}>
          {range(cardCount).map((index) => (
            <SkeletonItem key={index} className={classes.card} />
          ))}
        </div>
      </div>
      <div className={classes.nextSection}>
        <SkeletonLine width="180px" height={20} />
        <SkeletonItem className={classes.rows} />
      </div>
    </Skeleton>
  )
}
