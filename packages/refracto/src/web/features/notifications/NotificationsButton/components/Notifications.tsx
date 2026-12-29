import { Button, Subtitle2 } from "@fluentui/react-components"
import { Settings20Regular } from "@fluentui/react-icons"
import { useGetNoticesInfiniteQuery, useMarkNoticesReadMutation } from "../../../../shared/api/reviewApi.ts"
import { Hint } from "../../../../shared/components/Hint/Hint.tsx"
import { useLostFocus } from "../../../../shared/hooks/useLostFocus.ts"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"
import { useSave } from "../../../../shared/hooks/useSave.ts"
import { NoticeList } from "./NoticeList.tsx"
import { useNotificationsStyles } from "./Notifications.styles.ts"

export interface NotificationsProps {
  titleId: string
  unreadCount: number
  /** Someone goes to another page. */
  onLeave: () => void
}

export function Notifications({ titleId, unreadCount, onLeave }: NotificationsProps) {
  const classes = useNotificationsStyles()
  const save = useSave()
  // The list below loads it.
  const hasList = useGetNoticesInfiniteQuery().data !== undefined
  const [markNoticesRead] = useMarkNoticesReadMutation()
  const settingsLink = usePageLink({ to: "/settings", search: { tab: "notifications" } }, onLeave)
  // The button that marks something as read goes away with that.
  const title = useLostFocus<HTMLDivElement>(`${unreadCount}`, `${unreadCount}`)

  return (
    <>
      <div className={classes.header}>
        <div ref={title} tabIndex={-1} className={classes.title}>
          <Subtitle2 as="h2" id={titleId} className={classes.name}>
            Notifications
          </Subtitle2>
        </div>
        {hasList && unreadCount > 0 && (
          <Button
            appearance="subtle"
            onClick={() =>
              save("Your notifications weren’t marked as read", () => markNoticesRead({ id: null }).unwrap())
            }
          >
            Mark all as read
          </Button>
        )}
        <Hint label="Choose what reaches you">
          <Button as="a" appearance="subtle" icon={<Settings20Regular />} {...settingsLink} />
        </Hint>
      </div>
      <div className={classes.content}>
        <NoticeList onLeave={onLeave} />
      </div>
    </>
  )
}
