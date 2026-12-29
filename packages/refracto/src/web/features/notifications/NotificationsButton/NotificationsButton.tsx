import { useGetUnreadNoticeCountQuery } from "../../../shared/api/reviewApi.ts"
import { NotificationsPopover } from "./components/NotificationsPopover.tsx"

/** The bell on top of every page. A server without notifications doesn't have it. */
export function NotificationsButton() {
  const { data: unreadCount } = useGetUnreadNoticeCountQuery()

  return unreadCount === undefined ? null : <NotificationsPopover />
}
