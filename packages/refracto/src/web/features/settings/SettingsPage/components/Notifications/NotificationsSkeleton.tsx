import { Skeleton, SkeletonItem } from "@fluentui/react-components"
import { SkeletonLine } from "../../../../../shared/components/skeletons/SkeletonLine.tsx"
import { fadeOut, pickWidth, range } from "../../../../../shared/components/skeletons/skeletons.utils.ts"
import { emailTopics } from "./emailTopics.ts"
import { useNotificationSettingsStyles } from "./NotificationSettings.styles.ts"

export function NotificationsSkeleton() {
  const classes = useNotificationSettingsStyles()

  return (
    <Skeleton aria-label="Loading settings" className={classes.columns}>
      <div className={classes.loadingSettings}>
        <div className={classes.loadingTitle}>
          <SkeletonLine width="130px" height={20} />
        </div>
        {range(emailTopics.length).map((index) => (
          <div key={index} className={classes.loadingRow} style={{ opacity: fadeOut(index, emailTopics.length) }}>
            <SkeletonLine width={pickWidth([52, 46, 50, 70, 58], index)} height={16} />
            <SkeletonItem className={classes.loadingSwitch} />
          </div>
        ))}
      </div>
      <SkeletonItem className={classes.loadingEmail} />
    </Skeleton>
  )
}
