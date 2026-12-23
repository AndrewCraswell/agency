import { Skeleton, SkeletonItem } from "@fluentui/react-components"
import { HeroGrid } from "../HeroGrid/HeroGrid.tsx"
import { useSkeletonStyles } from "./skeletons.styles.ts"

export interface HeroSkeletonProps {
  label: string
}

export function HeroSkeleton({ label }: HeroSkeletonProps) {
  const classes = useSkeletonStyles()

  return (
    <Skeleton aria-label={label}>
      <HeroGrid
        aside={
          <>
            <SkeletonItem className={classes.heroSmall} />
            <SkeletonItem className={classes.heroSmall} />
          </>
        }
      >
        <SkeletonItem className={classes.hero} />
      </HeroGrid>
    </Skeleton>
  )
}
