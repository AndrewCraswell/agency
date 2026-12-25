import { uniqBy } from "es-toolkit"
import type { Notice } from "../../../../review/model.ts"
import { formatDay } from "../../../shared/format.ts"

export const NOTICE_FILTERS = ["all", "unread", "mentions", "reviews"] as const

export type NoticeFilter = (typeof NOTICE_FILTERS)[number]

export interface NoticeGroup {
  id: string
  title: string
  notices: readonly Notice[]
  /** The title is a day, and not the run that they are all about. */
  isDay: boolean
}

/** With more messages than this, the list shows them by run, so that a busy one doesn't bury the others. */
const MOST_BY_DAY = 12

const events: Record<Notice["kind"], string> = {
  mention: "mentioned you",
  reply: "replied to you",
  resolved: "resolved your comment",
  review: "asked you to review"
}

/** Says what happened, such as "Kat Larsson mentioned you". */
export function describeEvent({ by, kind }: Pick<Notice, "by" | "kind">): string {
  return `${by.name} ${events[kind]}`
}

/** Picks the messages to list. The open one stays, even when reading it means that it doesn't fit anymore. */
export function filterNotices(
  notices: readonly Notice[],
  filter: NoticeFilter,
  openId: string | undefined
): readonly Notice[] {
  return notices.filter((notice) => notice.id === openId || fits(notice, filter))
}

export function groupNotices(notices: readonly Notice[], now: Date): readonly NoticeGroup[] {
  const isDay = notices.length <= MOST_BY_DAY

  const describe = ({ createdAt, run }: Notice) => {
    const day = formatDay(createdAt, now)

    return isDay ? { id: day, title: day } : run
  }

  // An object would sort the runs by their number. The latest news comes first.
  return uniqBy(notices.map(describe), ({ id }) => id).map(({ id, title }) => ({
    id,
    title,
    isDay,
    notices: notices.filter((notice) => describe(notice).id === id)
  }))
}

function fits({ kind, isUnread }: Notice, filter: NoticeFilter): boolean {
  switch (filter) {
    case "all":
      return true
    case "unread":
      return isUnread
    case "mentions":
      return kind === "mention"
    case "reviews":
      return kind === "review"
  }
}
