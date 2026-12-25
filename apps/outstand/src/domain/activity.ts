import type { Organization } from "./model"

export const topics = [
  "Approval requests",
  "Changes and approvals",
  "Comments and mentions",
  "Publishing results",
  "Disconnected accounts",
  "New messages"
]

export const deliveryMethods = ["In app", "Email", "Slack", "Teams"]

export function enabled(prefs: Organization["preferences"], workspaceId: string, event: string, method: string) {
  const preference = prefs["notify-" + workspaceId + event + method]

  return preference ? preference === "yes" : method === "In app"
}

export function digest(w: Organization, workspaceId: string, now: Date, prefs = w.preferences) {
  if (prefs.digest === "Off") {
    return []
  }

  const since = now.getTime() - (prefs.digest === "Weekly digest" ? 7 : 1) * 86400000

  return (w.audit ?? []).filter(
    (e) =>
      e.workspaceId === workspaceId &&
      e.event &&
      enabled(prefs, workspaceId, e.event, "Email") &&
      Date.parse(e.at) >= since &&
      Date.parse(e.at) <= now.getTime()
  )
}

export function age(item: Pick<Organization["alerts"][number], "time" | "at">, now: Date) {
  if (!item.at) {
    return item.time
  }

  const min = Math.floor((now.getTime() - Date.parse(item.at)) / 60000)

  if (min < 1) {
    return "Just now"
  }

  if (min < 60) {
    return min + " min ago"
  }

  if (min < 1440) {
    return Math.floor(min / 60) + " hr ago"
  }

  return new Date(item.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })
}
