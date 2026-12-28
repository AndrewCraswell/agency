import { Skeleton } from "@fluentui/react-components"
import { SkeletonLine } from "../../../../shared/components/skeletons/SkeletonLine.tsx"
import { SetupHeaderSkeleton } from "../../SetupPage/components/SetupHeader.tsx"
import { useFirstRunPageStyles } from "../FirstRunPage.styles.ts"
import { FirstRunPictures } from "./FirstRunPictures.tsx"
import { useFirstRunSkeletonStyles } from "./FirstRunSkeleton.styles.ts"

const STEP_WIDTHS = ["160px", "120px", "96px", "108px"]

export function FirstRunSkeleton() {
  const pageClasses = useFirstRunPageStyles()
  const classes = useFirstRunSkeletonStyles()

  return (
    <>
      <SetupHeaderSkeleton />
      <div className={pageClasses.page}>
        <Skeleton aria-hidden className={classes.steps}>
          <SkeletonLine width="200px" height={24} />
          {STEP_WIDTHS.map((width) => (
            <SkeletonLine key={width} width={width} height={14} />
          ))}
        </Skeleton>
        <FirstRunPictures pictures={[]} />
      </div>
    </>
  )
}
