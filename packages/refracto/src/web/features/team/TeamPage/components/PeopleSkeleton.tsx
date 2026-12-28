import { Card, Skeleton, SkeletonItem } from "@fluentui/react-components"
import { range } from "es-toolkit"
import { usePeopleTableStyles } from "./PeopleTable.styles.ts"

const ROW_COUNT = 6

export function PeopleSkeleton() {
  const classes = usePeopleTableStyles()

  return (
    <Skeleton aria-label="Loading people">
      <Card className={classes.card}>
        {range(ROW_COUNT).map((index) => (
          <div key={index} className={classes.row}>
            <div className={classes.person}>
              <SkeletonItem size={40} className={classes.loadingPicture} />
              <div className={classes.loadingWords}>
                <SkeletonItem size={16} className={classes.loadingName} />
                <SkeletonItem size={12} className={classes.loadingAddress} />
              </div>
            </div>
          </div>
        ))}
      </Card>
    </Skeleton>
  )
}
