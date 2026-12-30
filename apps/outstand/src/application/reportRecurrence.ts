import type { Organization } from "../domain/model"
import { monthLabel, periodStart } from "../domain/reports.ts"
import { reportSetting } from "../domain/reportSettings.ts"
import { captureResults } from "../domain/reportSnapshot.ts"

export const deliverySchedules = ["First weekday at 9 AM Pacific", "First Monday at 9 AM Pacific"] as const

const clock = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  hourCycle: "h23"
})

export function duePeriod(now: Date, schedule: string) {
  const time = Object.fromEntries(clock.formatToParts(now).map((p) => [p.type, Number(p.value)]))
  const first = new Date(Date.UTC(time.year, time.month - 1, 1)).getUTCDay()
  const weekdays = [2, 1, 1, 1, 1, 1, 3]
  const due = schedule === deliverySchedules[1] ? 1 + ((8 - first) % 7) : weekdays[first]

  if (time.day < due || (time.day === due && time.hour < 9)) {
    return
  }

  return monthLabel(new Date(time.year, time.month - 2, 1))
}

export function competingSchedule(
  data: Organization,
  source: Pick<Organization["reports"][number], "id" | "workspaceId">
) {
  return data.reports.find(
    (row) =>
      row.workspaceId === source.workspaceId &&
      row.id !== source.id &&
      data.preferences[reportSetting(row.id, "repeat")] === "on"
  )
}

export function setRecurrence(data: Organization, id: string, running: boolean) {
  const source = data.reports.find((row) => row.id === id)
  const key = reportSetting(id, "repeat")

  if (!source || !["on", "paused"].includes(data.preferences[key] ?? "")) {
    return false
  }

  if (running && competingSchedule(data, source)) {
    return false
  }

  data.preferences[key] = running ? "on" : "paused"

  return true
}

export function recurringDrafts(data: Organization, now: Date) {
  const next = structuredClone(data)

  for (const source of data.reports) {
    if (data.preferences[reportSetting(source.id, "repeat")] !== "on") {
      continue
    }

    const period = duePeriod(now, data.preferences[reportSetting(source.id, "schedule")])

    if (
      !period ||
      !(periodStart(source.period) < periodStart(period)) ||
      next.reports.some((r) => r.workspaceId === source.workspaceId && r.period === period)
    ) {
      continue
    }

    const preparedAt = now.toISOString()
    const snapshot = captureResults(data, source.workspaceId, period, preparedAt)

    if (!snapshot) {
      continue
    }

    const id = crypto.randomUUID()

    next.reports.unshift({
      id,
      workspaceId: source.workspaceId,
      title: period + " performance",
      period,
      recipient: source.recipient,
      body: "",
      sections: source.sections,
      snapshot,
      preparedAt,
      sourceReport: source.id
    })

    for (const key of [
      "layout",
      "branding",
      "channels",
      "topPosts",
      "compare",
      "showNext",
      "boost",
      "deliveryNotes",
      "attachPdf",
      "reviewDelivery",
      "target",
      "goal"
    ]) {
      const value = data.preferences[reportSetting(source.id, key)]

      if (value !== undefined) {
        next.preferences[reportSetting(id, key)] = value
      }
    }
  }

  return next
}
