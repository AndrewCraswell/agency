import { Caption1Strong, List } from "@fluentui/react-components"
import { Alert28Regular } from "@fluentui/react-icons"
import { useId } from "react"
import { useGetNoticesInfiniteQuery } from "../../../../shared/api/reviewApi.ts"
import { LoadError } from "../../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { formatAge } from "../../../../shared/format.ts"
import { useNow } from "../../../../shared/hooks/useNow.ts"
import { groupByDay, type NoticeDay } from "../NotificationsButton.utils.ts"
import { CHECK_AGAIN } from "./checkAgain.ts"
import { MoreNotices } from "./MoreNotices.tsx"
import { NoticeItem } from "./NoticeItem.tsx"
import { useNoticeListStyles } from "./NoticeList.styles.ts"
import { NoticesSkeleton } from "./NoticesSkeleton.tsx"

export interface NoticeListProps {
  onLeave: () => void
}

export function NoticeList({ onLeave }: NoticeListProps) {
  const now = useNow()

  const { data, error, isFetching, isFetchingNextPage, isFetchNextPageError, hasNextPage, refetch, fetchNextPage } =
    useGetNoticesInfiniteQuery(undefined, { ...CHECK_AGAIN, refetchOnMountOrArgChange: true })

  if (!data) {
    return error ? (
      <LoadError isSmall subject="Your notifications" error={error} isRetrying={isFetching} onRetry={refetch} />
    ) : (
      <NoticesSkeleton />
    )
  }

  const notices = data.pages.flatMap((page) => page.notices)

  if (notices.length === 0 && !hasNextPage) {
    return (
      <Placeholder isSmall icon={<Alert28Regular />} title="You’re all caught up">
        When someone mentions you, answers you, or asks for a review, it shows up here.
      </Placeholder>
    )
  }

  return (
    <>
      {groupByDay(notices, now).map((day) => (
        <Day key={day.name} day={day} now={now} onLeave={onLeave} />
      ))}
      {hasNextPage && (
        <MoreNotices isLoading={isFetchingNextPage} hasFailed={isFetchNextPageError} onLoad={fetchNextPage} />
      )}
    </>
  )
}

interface DayProps {
  day: NoticeDay
  now: Date
  onLeave: () => void
}

function Day({ day: { name, notices }, now, onLeave }: DayProps) {
  const classes = useNoticeListStyles()
  const id = useId()

  return (
    <div className={classes.day}>
      <Caption1Strong as="h3" id={id} className={classes.name}>
        {name}
      </Caption1Strong>
      <List aria-labelledby={id} className={classes.list}>
        {notices.map((notice) => (
          <NoticeItem
            key={notice.id}
            notice={notice}
            // Every other day already says when it was.
            age={name === "Today" ? formatAge(notice.createdAt, now) : null}
            onLeave={onLeave}
          />
        ))}
      </List>
    </div>
  )
}
