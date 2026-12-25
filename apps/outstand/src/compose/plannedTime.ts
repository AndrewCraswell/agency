import { scheduleInstant, workspaceZone } from "../domain/clock.ts"
import { zoneName } from "../domain/dates.ts"
import type { Post } from "../domain/model"

export function plannedTime(post: Post, preferences: Record<string, string>, weekday = false) {
  const timeZone = workspaceZone(preferences, post.workspaceId)
  const instant = scheduleInstant(post.date, timeZone)

  if (instant === undefined || !Number.isFinite(instant)) {
    return ""
  }

  const date = new Date(instant)

  const time = date.toLocaleString("en-US", {
    timeZone,
    weekday: weekday ? "long" : undefined,
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  })

  return time.replace(":00 ", " ") + " " + zoneName(date, timeZone).replace(/ Time$/, "")
}
