import { Body1, ListItem, mergeClasses } from "@fluentui/react-components"
import type { Notice } from "../../../../../review/model.ts"
import { CoverLink } from "../../../../shared/components/CoverLink/CoverLink.tsx"
import { MarkedAvatar } from "../../../../shared/components/MarkedAvatar/MarkedAvatar.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { UnreadDot } from "../../../../shared/components/UnreadDot/UnreadDot.tsx"
import { describeEvent } from "../InboxPage.utils.ts"
import { useNoticeItemStyles } from "./NoticeItem.styles.ts"

export interface NoticeItemProps {
  notice: Notice
  isCurrent: boolean
  /** How long ago it was, unless the list says that already. */
  age: string | null
}

/** What happened comes first, so that people can go through the list at a glance. */
export function NoticeItem({ notice, isCurrent, age }: NoticeItemProps) {
  const classes = useNoticeItemStyles()
  const { id, by, kind, text, about, isUnread } = notice

  return (
    <ListItem className={mergeClasses(classes.item, isCurrent && classes.current)}>
      <MarkedAvatar name={by.name} size={36} mark={kind} />
      <span className={classes.words}>
        <span className={classes.heading}>
          <CoverLink address={{ to: "/inbox/$noticeId", params: { noticeId: id }, search: true }} isCurrent={isCurrent}>
            <Body1 wrap={false} truncate className={mergeClasses(classes.event, isUnread && classes.unread)}>
              {describeEvent(notice)}
            </Body1>
          </CoverLink>
          {isUnread && <UnreadDot />}
        </span>
        <Body1 wrap={false} truncate className={classes.text}>
          {text}
        </Body1>
        <Quiet isSmall isTruncated>
          {age ? `${age}, ${about}` : about}
        </Quiet>
      </span>
    </ListItem>
  )
}
