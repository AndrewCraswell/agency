import { digest } from "../domain/activity.ts"
import { workspaceZone } from "../domain/clock.ts"
import type { Organization } from "../domain/model"
import { reportRecipients } from "../domain/reportRecipients.ts"
import { enabled } from "../domain/reportSettings.ts"

type Report = Organization["reports"][number]

function timeInZone(w: Organization, workspaceId: string, now: Date) {
  const local = new Intl.DateTimeFormat("sv-SE", {
    timeZone: workspaceZone(w.preferences, workspaceId),
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).format(now)

  return { day: local.slice(0, 10), hour: Number(local.slice(11, 13)) }
}

export function reportDue(w: Organization, row: Report, now: Date) {
  if (row.sentAt || !row.snapshot || !reportRecipients(row.recipient)?.length || enabled(w, row.id, "reviewDelivery")) {
    return false
  }

  if (row.sourceReport && row.preparedAt && !row.delivery) {
    return w.preferences["repeat-" + row.sourceReport] === "on"
  }

  const { day, hour } = timeInZone(w, row.workspaceId, now)

  return !!row.delivery && (row.delivery < day || (row.delivery === day && hour >= 9))
}

export function scheduledDigests(w: Organization, now: Date) {
  const weekly = w.preferences.digest === "Weekly digest"

  return w.workspaces.flatMap((workspace) => {
    const { day, hour } = timeInZone(w, workspace.id, now)

    if (hour < 9 || (weekly && new Date(day + "T00:00:00Z").getUTCDay() !== 1)) {
      return []
    }

    const entries = digest(w, workspace.id, now, w.preferences)

    if (!entries.length) {
      return []
    }

    return [
      {
        id: "digest-" + workspace.id + "-" + day,
        workspaceId: workspace.id,
        subject: workspace.name + (weekly ? " weekly digest" : " daily digest"),
        content: entries.map((entry) => entry.actor + " " + entry.detail).join("\n")
      }
    ]
  })
}
