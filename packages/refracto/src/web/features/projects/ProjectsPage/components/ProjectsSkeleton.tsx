import { Skeleton, SkeletonItem } from "@fluentui/react-components"
import { CardsSkeleton } from "../../../../shared/components/skeletons/CardsSkeleton.tsx"
import { CARD_WIDTH, MOST_COLUMNS } from "./ProjectCards.tsx"
import { useProjectListStyles } from "./ProjectList.styles.ts"

const CARD_COUNT = 6
const SEARCH_HEIGHT = 32

export function ProjectsSkeleton() {
  const classes = useProjectListStyles()

  return (
    <>
      <Skeleton aria-hidden>
        <SkeletonItem size={SEARCH_HEIGHT} className={classes.search} />
      </Skeleton>
      <CardsSkeleton label="Loading projects" count={CARD_COUNT} minWidth={CARD_WIDTH} mostColumns={MOST_COLUMNS} />
    </>
  )
}
