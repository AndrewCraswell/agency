import { Skeleton, SkeletonItem, Subtitle1 } from "@fluentui/react-components"
import { useMediaQuery } from "@mantine/hooks"
import { SkeletonLine } from "../../../../shared/components/skeletons/SkeletonLine.tsx"
import { fadeOut, pickWidth, range } from "../../../../shared/components/skeletons/skeletons.utils.ts"
import { roundPlaceholder } from "../../../../shared/geometry.ts"
import { useNewProjectSkeletonStyles } from "./NewProjectSkeleton.styles.ts"
import { STEPS_QUERY, useNewProjectStepsStyles } from "./NewProjectSteps.styles.ts"

const ROW_COUNT = 10
const CARD_COUNT = 3

export function NewProjectSkeleton() {
  const classes = useNewProjectStepsStyles()
  const isNarrow = useMediaQuery(STEPS_QUERY, false, { getInitialValueInEffect: false })

  return (
    <div className={classes.root}>
      <div className={classes.repositories}>
        <Subtitle1 as="h2" className={classes.title}>
          Repository
        </Subtitle1>
        <Skeleton aria-hidden>
          <SkeletonItem size={32} />
        </Skeleton>
        <RepositoriesSkeleton />
      </div>
      {!isNarrow && (
        <div className={classes.storybooks}>
          <Subtitle1 as="h2" className={classes.title}>
            Storybook
          </Subtitle1>
          <StorybooksSkeleton />
        </div>
      )}
    </div>
  )
}

export function RepositoriesSkeleton() {
  const classes = useNewProjectSkeletonStyles()

  return (
    <Skeleton aria-label="Loading repositories" className={classes.rows}>
      {range(ROW_COUNT).map((index) => (
        <div key={index} className={classes.row} style={{ opacity: fadeOut(index, ROW_COUNT) }}>
          <SkeletonItem {...roundPlaceholder} size={20} />
          <span className={classes.rowName}>
            <SkeletonLine width={pickWidth([32, 44, 26, 38], index)} height={16} />
          </span>
          <span className={classes.rowAge}>
            <SkeletonLine width="100%" />
          </span>
        </div>
      ))}
    </Skeleton>
  )
}

export function StorybooksSkeleton() {
  const classes = useNewProjectSkeletonStyles()

  return (
    <Skeleton aria-label="Looking for Storybooks" className={classes.cards}>
      {range(CARD_COUNT).map((index) => (
        <div key={index} className={classes.card} style={{ opacity: fadeOut(index, CARD_COUNT) }}>
          <SkeletonItem size={24} style={{ width: 24 }} />
          <span className={classes.cardWords}>
            <SkeletonLine width={pickWidth([48, 36, 42], index)} height={16} />
            <SkeletonLine width={pickWidth([30, 24, 34], index)} />
          </span>
        </div>
      ))}
    </Skeleton>
  )
}
