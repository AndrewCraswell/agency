import { Body1, Button, Link, ListItem, mergeClasses } from "@fluentui/react-components"
import { MailRead20Regular } from "@fluentui/react-icons"
import type { MouseEvent } from "react"
import { describeEvent } from "../../../../../review/describeEvent.ts"
import type { Notice } from "../../../../../review/model.ts"
import { useMarkNoticesReadMutation } from "../../../../shared/api/reviewApi.ts"
import { linkToConversation } from "../../../../shared/components/Conversation/Conversation.utils.ts"
import { useCoverLinkStyles } from "../../../../shared/components/CoverLink/CoverLink.styles.ts"
import { Hint } from "../../../../shared/components/Hint/Hint.tsx"
import { MarkedAvatar } from "../../../../shared/components/MarkedAvatar/MarkedAvatar.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { UnreadDot } from "../../../../shared/components/UnreadDot/UnreadDot.tsx"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"
import { useSave } from "../../../../shared/hooks/useSave.ts"
import { isPlainClick } from "../../../../shared/isPlainClick.ts"
import { inProject } from "../NotificationsButton.utils.ts"
import { noticeItemClassNames, useNoticeItemStyles } from "./NoticeItem.styles.ts"

export interface NoticeItemProps {
  notice: Notice
  /** How long ago it was, unless the list says that already. */
  age: string | null
  onLeave: () => void
}

/** The whole row leads to what it is about. */
export function NoticeItem({ notice, age, onLeave }: NoticeItemProps) {
  const classes = useNoticeItemStyles()
  const { link: coverLink } = useCoverLinkStyles()
  const save = useSave()
  const [markNoticesRead] = useMarkNoticesReadMutation()
  const { id, by, kind, text, project, run, conversation, isUnread } = notice
  const isTitle = kind === "review"

  const markRead = () => save("This wasn’t marked as read", () => markNoticesRead({ id }).unwrap())

  function handleOpen(event: MouseEvent) {
    if (isUnread) {
      void markRead()
    }

    if (isPlainClick(event)) {
      onLeave()
    }
  }

  const inApp = usePageLink(
    conversation ? linkToConversation(run.id, conversation) : { to: "/runs/$runId", params: { runId: run.id } },
    handleOpen
  )

  // Another project loads the app again, so that nothing of this one stays in its memory.
  const link = project.isOpen ? inApp : { href: inProject(project.id, inApp.href), onClick: handleOpen }

  return (
    <ListItem className={classes.item}>
      <MarkedAvatar name={by.name} size={36} mark={kind} />
      <span className={classes.words}>
        <Link {...link} className={coverLink}>
          <Body1 className={mergeClasses(isUnread && classes.unread)}>{describeEvent(notice)}</Body1>
        </Link>
        {text === null ? (
          <Quiet>This comment was deleted</Quiet>
        ) : (
          <Body1 className={mergeClasses(classes.text, !isTitle && classes.comment)}>{text}</Body1>
        )}
        {age && <Quiet isSmall>{age}</Quiet>}
      </span>
      <span className={classes.end}>
        {isUnread && (
          <>
            <span className={noticeItemClassNames.dot}>
              <UnreadDot />
            </span>
            <Hint label="Mark as read">
              <Button
                appearance="transparent"
                icon={<MailRead20Regular />}
                className={mergeClasses(noticeItemClassNames.button, classes.button)}
                onClick={markRead}
              />
            </Hint>
          </>
        )}
      </span>
    </ListItem>
  )
}
