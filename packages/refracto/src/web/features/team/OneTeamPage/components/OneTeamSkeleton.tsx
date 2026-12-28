import { Card, Skeleton, SkeletonItem } from "@fluentui/react-components"
import { SkeletonLine } from "../../../../shared/components/skeletons/SkeletonLine.tsx"
import { range } from "../../../../shared/components/skeletons/skeletons.utils.ts"
import { useOneTeamPageStyles } from "../OneTeamPage.styles.ts"
import { TeamHeader } from "./TeamHeader.tsx"
import { useTeamRowsStyles } from "./teamRows.styles.ts"

/** How many rows each list has. */
const LISTS = [5, 2]

export function OneTeamSkeleton() {
  const pageClasses = useOneTeamPageStyles()
  const classes = useTeamRowsStyles()

  return (
    <>
      <TeamHeader
        title={
          <Skeleton aria-hidden>
            <SkeletonLine width="120px" height={24} />
          </Skeleton>
        }
      />
      <Skeleton aria-label="Loading team" className={pageClasses.content}>
        {LISTS.map((rowCount) => (
          <Card key={rowCount} className={classes.card}>
            <div className={classes.rows}>
              {range(rowCount).map((index) => (
                <div key={index} className={classes.row}>
                  <SkeletonItem size={40} className={classes.loadingPicture} />
                  <span className={pageClasses.loadingWords}>
                    <SkeletonLine width="140px" height={16} />
                    <SkeletonLine width="180px" height={12} />
                  </span>
                </div>
              ))}
            </div>
          </Card>
        ))}
      </Skeleton>
    </>
  )
}
