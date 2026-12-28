import { mergeClasses, Skeleton, SkeletonItem } from "@fluentui/react-components"
import { ProjectHeaderSkeleton } from "../../../../shared/components/ProjectHeader/ProjectHeader.tsx"
import { CardsSkeleton } from "../../../../shared/components/skeletons/CardsSkeleton.tsx"
import { SkeletonLine } from "../../../../shared/components/skeletons/SkeletonLine.tsx"
import { useFirstPicturesStyles } from "./FirstPictures.styles.ts"
import { BACK_TO_RUNS } from "./FirstPicturesHeader.tsx"
import { GRID } from "./PictureGrid.tsx"

const CARDS = 15

export function FirstPicturesSkeleton() {
  const classes = useFirstPicturesStyles()

  return (
    <>
      <ProjectHeaderSkeleton back={BACK_TO_RUNS} />
      <div className={mergeClasses(classes.page, classes.still)}>
        <Skeleton aria-hidden className={classes.top}>
          <span className={classes.loadingWords}>
            <SkeletonLine width="160px" height={28} />
            <SkeletonLine width="200px" />
          </span>
          <SkeletonItem size={32} className={classes.loadingButton} />
        </Skeleton>
        <CardsSkeleton label="Loading the first pictures" count={CARDS} {...GRID} />
      </div>
    </>
  )
}
