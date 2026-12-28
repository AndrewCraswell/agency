import { isString } from "es-toolkit"

const TIME_FIELDS = new Set([
  "answeredAt",
  "approvedAt",
  "changedAt",
  "checkedAt",
  "committedAt",
  "createdAt",
  "expiresAt",
  "joinedAt",
  "resolvedAt",
  "startedAt",
  "week"
])

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

/** Every time in the demo is either at most this old, or more than a day old. */
const RECENT_MS = 6 * HOUR_MS

/**
 * Keeps the demo's times recent, so "6 min ago" stays true whenever someone opens it. "Yesterday" does too, except shortly
 * after midnight: what happened a few hours ago was yesterday then, so older times move back by one more day to stay older.
 */
export function createDemoClock(demoNow: string) {
  const start = Date.parse(demoNow)

  function move(value: string, now: number): string {
    const time = Date.parse(value)
    const isRecent = start - time <= RECENT_MS
    const distance = isRecent ? now - start : wholeDaysBetween(start, now) * DAY_MS

    return new Date(time + distance).toISOString()
  }

  return {
    /** Moves every time in a value so that the demo's day becomes today. Equal times stay equal, which keeps lists in order. */
    toNow<T>(this: void, value: T): T {
      const now = Date.now()

      return JSON.parse(JSON.stringify(value), <Field>(key: string, field: Field) =>
        TIME_FIELDS.has(key) && isString(field) ? move(field, now) : field
      )
    },
    toDemoTime: (time: Date) => new Date(time.getTime() - Date.now() + start).toISOString()
  }
}

/** Counts the days that older times can move without getting ahead of the recent ones. */
function wholeDaysBetween(start: number, now: number): number {
  const calendarDays = Math.round((startOfDay(now) - startOfDay(start)) / DAY_MS)
  const daysInOrder = Math.floor((now - start + DAY_MS - RECENT_MS) / DAY_MS)

  return Math.min(calendarDays, daysInOrder)
}

function startOfDay(time: number): number {
  return new Date(time).setHours(0, 0, 0, 0)
}
