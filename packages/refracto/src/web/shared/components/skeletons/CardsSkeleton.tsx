import { Skeleton, SkeletonItem } from "@fluentui/react-components"
import { CardGrid } from "../CardGrid/CardGrid.tsx"
import { SkeletonLine } from "./SkeletonLine.tsx"
import { useSkeletonStyles } from "./skeletons.styles.ts"
import { fadeOut, pickWidth, range } from "./skeletons.utils.ts"

export interface CardsSkeletonProps {
  label: string
  count?: number
}

const CARDS_IN_ROW = 4

export function CardsSkeleton({ label, count = 8 }: CardsSkeletonProps) {
  const classes = useSkeletonStyles()

  return (
    <Skeleton aria-label={label}>
      <CardGrid>
        {range(count).map((index) => (
          <div
            key={index}
            className={classes.card}
            style={{ opacity: fadeOut(Math.floor(index / CARDS_IN_ROW), count / CARDS_IN_ROW) }}
          >
            <SkeletonItem className={classes.cardPicture} />
            <div className={classes.cardText}>
              <SkeletonLine width={pickWidth([52, 38, 60, 44], index)} height={16} />
              <SkeletonLine width="30%" />
            </div>
          </div>
        ))}
      </CardGrid>
    </Skeleton>
  )
}
