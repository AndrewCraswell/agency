import { mergeClasses, Skeleton, SkeletonItem } from "@fluentui/react-components"
import type { Notice } from "../../../../../review/model.ts"
import { useGetRunQuery } from "../../../../shared/api/reviewApi.ts"
import { LoadError } from "../../../../shared/components/LoadError/LoadError.tsx"
import { ReviewerList } from "../../../../shared/components/Reviewers/components/ReviewerList.tsx"
import { SidePanel } from "../../../../shared/components/SidePanel/SidePanel.tsx"
import { describeEvent } from "../InboxPage.utils.ts"
import { useNoticeDetailsStyles } from "./NoticeDetails.styles.ts"
import { NoticeHeader } from "./NoticeHeader.tsx"
import { ReviewInvitation } from "./ReviewInvitation.tsx"

export interface ReviewNoticeProps {
  notice: Notice
  isAlone: boolean
}

/** A run that someone wants this person to look at, with everyone else who was asked. */
export function ReviewNotice({ notice, isAlone }: ReviewNoticeProps) {
  const classes = useNoticeDetailsStyles()
  const { data: run, error, isFetching, refetch } = useGetRunQuery(notice.run.id)

  return (
    <>
      <section aria-label="Review request" className={mergeClasses(classes.main, classes.tall)}>
        <NoticeHeader notice={notice} isAlone={isAlone} title={describeEvent(notice)} />
        {run && <ReviewInvitation run={run} heading={isAlone ? "h2" : "h3"} />}
        {!run && error && (
          <LoadError isSmall subject="This run" error={error} isRetrying={isFetching} onRetry={refetch} />
        )}
        {!run && !error && (
          <Skeleton aria-label="Loading the run" className={classes.loading}>
            <SkeletonItem className={classes.picture} />
          </Skeleton>
        )}
      </section>
      {run && (
        <div className={classes.side}>
          <SidePanel label="Reviewers" className={classes.reviewers}>
            <ReviewerList run={run} />
          </SidePanel>
        </div>
      )}
    </>
  )
}
