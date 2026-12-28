import { Card, Skeleton, SkeletonItem } from "@fluentui/react-components"
import { CardGrid } from "../../../../../shared/components/CardGrid/CardGrid.tsx"
import { SkeletonLine } from "../../../../../shared/components/skeletons/SkeletonLine.tsx"
import { range } from "../../../../../shared/components/skeletons/skeletons.utils.ts"
import { roundPlaceholder } from "../../../../../shared/geometry.ts"
import { useAccountsSkeletonStyles } from "./AccountsSkeleton.styles.ts"

export function AccountsSkeleton() {
  const classes = useAccountsSkeletonStyles()

  return (
    <>
      <Skeleton aria-label="Loading your accounts">
        <Card className={classes.account}>
          <div className={classes.row}>
            <SkeletonItem size={96} className={classes.avatar} {...roundPlaceholder} />
            <span className={classes.words}>
              <SkeletonLine width="min(240px, 100%)" height={24} />
              <SkeletonLine width="min(140px, 60%)" height={16} />
            </span>
          </div>
        </Card>
      </Skeleton>
      <ProjectCardsSkeleton />
    </>
  )
}

/** The projects take longer than the account. */
export function ProjectCardsSkeleton() {
  const classes = useAccountsSkeletonStyles()

  return (
    <Skeleton aria-label="Loading your projects" className={classes.section}>
      <SkeletonLine width="200px" height={20} />
      <CardGrid minWidth={256} mostColumns={3}>
        {range(3).map((index) => (
          <SkeletonItem key={index} className={classes.project} />
        ))}
      </CardGrid>
    </Skeleton>
  )
}
