import type { Organization } from "../domain/model"
import { monthLabel, periodStart } from "../domain/reports.ts"
import { reportSetting } from "../domain/reportSettings.ts"
import { comparisonPeriod, captureResults } from "../domain/reportSnapshot.ts"

export const deliverySchedules = [
  "First weekday at 9 AM Pacific",
  "First Monday at 9 AM Pacific",
  "5th at 9 AM Pacific",
  "15th at 9 AM Pacific"
] as const

const clock = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Los_Angeles",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  hourCycle: "h23"
})

function deliveryDate(year: number, month: number, schedule: string) {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay()
  const weekdays = [2, 1, 1, 1, 1, 1, 3]

  switch (schedule) {
    case deliverySchedules[1]:
      return 1 + ((8 - first) % 7)
    case deliverySchedules[2]:
      return 5
    case deliverySchedules[3]:
      return 15
    default:
      return weekdays[first]
  }
}

function pacific(now: Date) {
  return Object.fromEntries(clock.formatToParts(now).map((p) => [p.type, Number(p.value)]))
}

export function nextDelivery(now: Date, schedule: string, sourcePeriod: string) {
  const { year, month } = pacific(now)
  const start = periodStart(sourcePeriod)
  const next = new Date(year, month - 1 + (duePeriod(now, schedule) ? 1 : 0), 1)
  const earliest = new Date(start.getFullYear(), start.getMonth() + 2, 1)
  const at = earliest > next ? earliest : next
  at.setDate(deliveryDate(at.getFullYear(), at.getMonth() + 1, schedule))

  return at.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
}

export function duePeriod(now: Date, schedule: string) {
  const time = pacific(now)
  const due = deliveryDate(time.year, time.month, schedule)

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

    const snapshot = captureResults(
      data,
      source.workspaceId,
      period,
      preparedAt,
      comparisonPeriod(period, data.preferences[reportSetting(source.id, "comparisonMonths")])
    )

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
      "comparisonMonths",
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
