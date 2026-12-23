import { Skeleton, SkeletonItem } from "@fluentui/react-components"
import { ListSkeleton } from "../../../../shared/components/skeletons/ListSkeleton.tsx"
import { useInboxPageStyles } from "../InboxPage.styles.ts"
import { useInboxSkeletonStyles } from "./InboxSkeleton.styles.ts"
import { useNoticeListStyles } from "./NoticeList.styles.ts"

export function InboxSkeleton() {
  const pageClasses = useInboxPageStyles()
  const listClasses = useNoticeListStyles()
  const classes = useInboxSkeletonStyles()

  return (
    <div className={pageClasses.body}>
      <div className={listClasses.root}>
        <ListSkeleton label="Loading your messages" count={7} />
      </div>
      <Skeleton aria-label="Loading the message" className={classes.message}>
        <SkeletonItem className={classes.picture} />
      </Skeleton>
    </div>
  )
}
