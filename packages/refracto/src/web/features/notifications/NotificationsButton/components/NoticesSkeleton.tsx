import { Skeleton, SkeletonItem } from "@fluentui/react-components"
import { SkeletonLine } from "../../../../shared/components/skeletons/SkeletonLine.tsx"
import { roundPlaceholder } from "../../../../shared/geometry.ts"
import { useNoticesSkeletonStyles } from "./NoticesSkeleton.styles.ts"

const ROWS = [
  { event: "56%", text: "80%", details: "44%" },
  { event: "50%", text: "65%", details: "53%" },
  { event: "62%", text: "74%", details: "41%" }
]

export function NoticesSkeleton() {
  const classes = useNoticesSkeletonStyles()

  return (
    <Skeleton aria-label="Loading your notifications" className={classes.root}>
      {ROWS.map(({ event, text, details }) => (
        <span key={event} className={classes.row}>
          <SkeletonItem {...roundPlaceholder} size={36} />
          <span className={classes.words}>
            <SkeletonLine width={event} height={16} />
            <SkeletonLine width={text} height={16} />
            <SkeletonLine width={details} />
          </span>
        </span>
      ))}
    </Skeleton>
  )
}
