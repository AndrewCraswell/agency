import { Button, Caption1Strong, List } from "@fluentui/react-components"
import { MailCheckmark20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { useId, useState } from "react"
import { useSetNoticesUnreadMutation } from "../../../../shared/api/reviewApi.ts"
import { Hint } from "../../../../shared/components/Hint/Hint.tsx"
import { formatAge } from "../../../../shared/format.ts"
import { useSave } from "../../../../shared/hooks/useSave.ts"
import type { NoticeGroup as Group } from "../InboxPage.utils.ts"
import { useNoticeGroupStyles } from "./NoticeGroup.styles.ts"
import { NoticeItem } from "./NoticeItem.tsx"

export interface NoticeGroupProps {
  group: Group
  currentId: string | undefined
  now: Date
}

/** How many messages about one run show before the rest fold away. One more isn't worth a button. */
const FEW = 4

export function NoticeGroup({ group, currentId, now }: NoticeGroupProps) {
  const classes = useNoticeGroupStyles()
  const id = useId()
  const navigate = useNavigate()
  const save = useSave()
  const [isExpanded, setIsExpanded] = useState(false)
  const [setNoticesUnread] = useSetNoticesUnreadMutation()
  const { title, notices, isDay } = group
  const unreadIds = notices.filter(({ isUnread }) => isUnread).map((notice) => notice.id)
  const isFolded = !isDay && !isExpanded && notices.length > FEW + 1
  const shown = isFolded ? notices.filter((notice, index) => index < FEW || notice.id === currentId) : notices

  return (
    <div className={classes.root}>
      <div className={classes.heading}>
        <Caption1Strong as="h2" id={id} wrap={false} truncate className={classes.title}>
          {title}
        </Caption1Strong>
        {!isDay && unreadIds.length > 1 && (
          <Hint label="Mark these as read">
            <Button
              size="small"
              appearance="subtle"
              icon={<MailCheckmark20Regular />}
              onClick={() =>
                save("These messages weren’t marked as read", () =>
                  setNoticesUnread({ ids: unreadIds, isUnread: false }).unwrap()
                )
              }
            />
          </Hint>
        )}
      </div>
      <List aria-labelledby={id} navigationMode="items" className={classes.list}>
        {shown.map((notice) => (
          <NoticeItem
            key={notice.id}
            notice={notice}
            isCurrent={notice.id === currentId}
            // A day that isn't today already says when it was.
            age={!isDay || title === "Today" ? formatAge(notice.createdAt, now) : null}
            onOpen={() => navigate({ to: "/inbox/$noticeId", params: { noticeId: notice.id }, search: true })}
          />
        ))}
      </List>
      {isFolded && (
        <Button size="small" appearance="subtle" className={classes.more} onClick={() => setIsExpanded(true)}>
          Show {notices.length - shown.length} more
        </Button>
      )}
    </div>
  )
}
