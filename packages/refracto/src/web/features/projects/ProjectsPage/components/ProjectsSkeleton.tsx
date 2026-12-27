import { Skeleton } from "@fluentui/react-components"
import { CardsSkeleton } from "../../../../shared/components/skeletons/CardsSkeleton.tsx"
import { SkeletonLine } from "../../../../shared/components/skeletons/SkeletonLine.tsx"
import { CARD_WIDTH } from "../../components/ProjectGrid.tsx"

const CARD_COUNT = 6
const MOST_COLUMNS = 3
const BAR_HEIGHT = 32

/** Not everybody has teams, so it only shows what every list has. */
export function ProjectsSkeleton() {
  return (
    <>
      <Skeleton aria-hidden>
        <SkeletonLine width="280px" height={BAR_HEIGHT} />
      </Skeleton>
      <CardsSkeleton label="Loading projects" count={CARD_COUNT} minWidth={CARD_WIDTH} mostColumns={MOST_COLUMNS} />
    </>
  )
}
