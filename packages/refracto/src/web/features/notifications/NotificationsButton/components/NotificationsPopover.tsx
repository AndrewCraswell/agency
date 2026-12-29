import { Button, CounterBadge, mergeClasses, Popover, PopoverSurface, PopoverTrigger } from "@fluentui/react-components"
import { Alert20Filled, Alert20Regular } from "@fluentui/react-icons"
import { useMediaQuery } from "@mantine/hooks"
import { useId, useState } from "react"
import { useGetUnreadNoticeCountQuery } from "../../../../shared/api/reviewApi.ts"
import { PHONE_QUERY } from "../../../../shared/media.ts"
import { CHECK_AGAIN } from "./checkAgain.ts"
import { Notifications } from "./Notifications.tsx"
import { useNotificationsPopoverStyles } from "./NotificationsPopover.styles.ts"

const MOST_SHOWN = 99

export function NotificationsPopover() {
  const classes = useNotificationsPopoverStyles()
  const titleId = useId()
  const isPhone = useMediaQuery(PHONE_QUERY)
  const [isOpen, setIsOpen] = useState(false)
  const { data: unreadCount = 0 } = useGetUnreadNoticeCountQuery(undefined, CHECK_AGAIN)

  return (
    <Popover
      trapFocus
      open={isOpen}
      positioning={{ position: "below", align: "end", offset: isPhone ? 12 : 8, overflowBoundaryPadding: 0 }}
      onOpenChange={(_, { open }) => setIsOpen(open)}
    >
      <span className={classes.place}>
        <PopoverTrigger disableButtonEnhancement>
          <Button
            appearance="transparent"
            aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
            icon={isOpen ? <Alert20Filled /> : <Alert20Regular />}
            className={mergeClasses(isOpen && classes.openBell)}
          />
        </PopoverTrigger>
        {unreadCount > 0 && (
          <CounterBadge
            aria-hidden
            count={unreadCount}
            overflowCount={MOST_SHOWN}
            size="small"
            color="danger"
            className={classes.count}
          />
        )}
      </span>
      <PopoverSurface aria-labelledby={titleId} className={classes.surface}>
        <Notifications titleId={titleId} unreadCount={unreadCount} onLeave={() => setIsOpen(false)} />
      </PopoverSurface>
    </Popover>
  )
}
