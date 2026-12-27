import { Skeleton, SkeletonItem } from "@fluentui/react-components"
import { CardGrid, type CardGridProps } from "../CardGrid/CardGrid.tsx"
import { SkeletonLine } from "./SkeletonLine.tsx"
import { useSkeletonStyles } from "./skeletons.styles.ts"
import { fadeOut, pickWidth, range } from "./skeletons.utils.ts"

export interface CardsSkeletonProps extends Pick<CardGridProps, "minWidth" | "mostColumns"> {
  label: string
  count?: number
}

const USUAL_COLUMNS = 4

export function CardsSkeleton({ label, count = 8, minWidth, mostColumns }: CardsSkeletonProps) {
  const classes = useSkeletonStyles()
  const cardsInRow = mostColumns ?? USUAL_COLUMNS

  return (
    <Skeleton aria-label={label}>
      <CardGrid minWidth={minWidth} mostColumns={mostColumns}>
        {range(count).map((index) => (
          <div
            key={index}
            className={classes.card}
            style={{ opacity: fadeOut(Math.floor(index / cardsInRow), count / cardsInRow) }}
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
