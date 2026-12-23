import { Button, Subtitle2 } from "@fluentui/react-components"
import { MailUnread20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import type { ReactNode } from "react"
import type { Notice } from "../../../../../review/model.ts"
import { useSetNoticesUnreadMutation } from "../../../../shared/api/reviewApi.ts"
import { BackButton } from "../../../../shared/components/BackButton/BackButton.tsx"
import { Hint } from "../../../../shared/components/Hint/Hint.tsx"
import { useSave } from "../../../../shared/hooks/useSave.ts"
import { useNoticeHeaderStyles } from "./NoticeHeader.styles.ts"

export interface NoticeHeaderProps {
  notice: Notice
  isAlone: boolean
  title: ReactNode
  action?: ReactNode
}

export function NoticeHeader({ notice, isAlone, title, action }: NoticeHeaderProps) {
  const classes = useNoticeHeaderStyles()
  const navigate = useNavigate()
  const save = useSave()
  const [setNoticesUnread] = useSetNoticesUnreadMutation()

  async function handleMarkAsUnread() {
    // An open message counts as read, so it has to close first.
    await navigate({ to: "/inbox", search: true })
    await save("The message wasn’t marked as unread", () =>
      setNoticesUnread({ ids: [notice.id], isUnread: true }).unwrap()
    )
  }

  return (
    <div className={classes.header}>
      {isAlone && (
        <BackButton keepsSearch to="/inbox">
          Inbox
        </BackButton>
      )}
      <Subtitle2 as={isAlone ? "h1" : "h2"} wrap={false} truncate className={classes.title}>
        {title}
      </Subtitle2>
      <span className={classes.space} />
      {!notice.isUnread && (
        <Hint label="Mark as unread">
          <Button appearance="subtle" icon={<MailUnread20Regular />} onClick={handleMarkAsUnread} />
        </Hint>
      )}
      {action}
    </div>
  )
}
