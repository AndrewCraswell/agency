import { describeError } from "../../../shared/api/describeError.ts"
import { useGetUnreadNoticeCountQuery } from "../../../shared/api/reviewApi.ts"
import { CHECK_AGAIN } from "./components/checkAgain.ts"
import { NotificationsPopover } from "./components/NotificationsPopover.tsx"

/** The bell on top of every page. A server without notifications doesn't have it, and nobody asks that one again. */
export function NotificationsButton() {
  const { data: unreadCount, error } = useGetUnreadNoticeCountQuery(undefined, { refetchOnFocus: false })
  const isMissing = describeError(error).isNotImplemented
  useGetUnreadNoticeCountQuery(undefined, { ...CHECK_AGAIN, skip: isMissing })

  return unreadCount === undefined ? null : <NotificationsPopover unreadCount={unreadCount} />
}
