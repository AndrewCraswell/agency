import { workspaceZone } from "./clock.ts"
import type { Post } from "./model"
import { localDate, plusDays, validSchedule } from "./posts.ts"

export const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

export const scheduleKey = (workspaceId: string, platform: string, day: string) =>
  ["schedule", workspaceId, platform, day].join("-")

export function dayTimes(preferences: Record<string, string>, workspaceId: string, platform: string, day: string) {
  const fallback = day === "Sun" || day === "Sat" ? "" : "08:15"

  return (preferences[scheduleKey(workspaceId, platform, day)] ?? fallback).split(",").filter(Boolean).sort()
}

export function nextSlot(
  preferences: Record<string, string>,
  now: Date,
  workspaceId: string,
  platform: string,
  planned: Post[]
) {
  const zone = workspaceZone(preferences, workspaceId)
  const first = new Date(new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(now) + "T12:00")
  const occupied = new Set(planned.map((p) => p.date.slice(0, 16)))

  for (let index = 0; index < 7 * (planned.length + 2); index++) {
    const date = plusDays(first, index)
    const day = weekdays[(date.getDay() + 6) % 7]

    for (const time of dayTimes(preferences, workspaceId, platform, day)) {
      const candidate = localDate(date) + "T" + time

      if (validSchedule(candidate, now.getTime(), zone) && !occupied.has(candidate)) {
        return candidate
      }
    }
  }
}
