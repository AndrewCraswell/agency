import { Skeleton } from "@fluentui/react-components"
import { SkeletonLine } from "../../../../shared/components/skeletons/SkeletonLine.tsx"
import { useInviteDialogStyles } from "./InviteDialog.styles.ts"

/** Stands in for the role and the teams. */
export function AccessSkeleton() {
  const classes = useInviteDialogStyles()

  return (
    <Skeleton aria-label="Loading teams and projects" className={classes.loading}>
      {["role", "teams"].map((field) => (
        <div key={field} className={classes.loadingField}>
          <SkeletonLine width="64px" height={16} />
          <SkeletonLine width="100%" height={32} />
        </div>
      ))}
    </Skeleton>
  )
}
