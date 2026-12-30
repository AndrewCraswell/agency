import type { Organization } from "../domain/model"
import { periodStart } from "../domain/reports"

export type Results = Organization["metrics"]

export type Traffic = "All" | "Organic" | "Boosted"

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 })
const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" })

export function count(n: number) {
  return n >= 10_000 ? compact.format(n) : n.toLocaleString()
}

export function dateRange(period: string) {
  const start = periodStart(period)

  if (!Number.isFinite(start.getTime())) {
    return period
  }

  const last = new Date(start.getFullYear(), start.getMonth() + 1, 0)

  return start.toLocaleDateString("en-US", { month: "long" }) + " 1–" + last.getDate() + ", " + start.getFullYear()
}

export function dayLabel(value: string) {
  return shortDate.format(new Date(value.includes("T") ? value : value + "T12:00"))
}

export function calendarDays(current: (number | null)[], period: string, prior: (number | null)[] = []) {
  const start = periodStart(period)

  return current.map((reach, i) => ({
    label: shortDate.format(new Date(start.getFullYear(), start.getMonth(), i + 1)),
    reach,
    prior: prior[i]
  }))
}

export function impressions(rows: Results) {
  return rows.length && rows.every((row) => row.impressions !== undefined)
    ? rows.reduce((n, row) => n + (row.impressions ?? 0), 0)
    : undefined
}

export function boostedReach(rows: Results) {
  if (!rows.length || rows.some((row) => row.boost === undefined)) {
    return undefined
  }

  return rows.reduce((total, row) => total + Object.values(row.boost?.dailyReach ?? {}).reduce((n, v) => n + v, 0), 0)
}

export function sourceReach(rows: Results, traffic: Traffic) {
  if (!rows.length) {
    return undefined
  }

  const total = rows.reduce((n, r) => n + r.reach, 0)

  if (traffic === "All") {
    return total
  }

  const paid = boostedReach(rows)

  if (paid === undefined) {
    return undefined
  }

  return traffic === "Boosted" ? paid : total - paid
}

export function dailyResults(rows: Results, traffic: Traffic, cumulative: boolean) {
  if (traffic !== "All" && boostedReach(rows) === undefined) {
    return []
  }

  const dates = new Map<string, { reach: number; paid: number }>()

  for (const row of rows) {
    for (const [date, value] of Object.entries(row.dailyReach ?? {})) {
      const day = dates.get(date) ?? { reach: 0, paid: 0 }
      day.reach += value
      day.paid += row.boost?.dailyReach[date] ?? 0
      dates.set(date, day)
    }
  }

  let sum = 0

  return [...dates.keys()].sort().map((date) => {
    const { reach = 0, paid = 0 } = dates.get(date) ?? {}
    const organic = reach - paid
    const value = { All: reach, Organic: organic, Boosted: paid }[traffic]
    sum += value

    return { date, reach: cumulative ? sum : value, organic, paid }
  })
}

export function videoInsight(
  first: { post: { title: string }; clicks: number },
  second: { post: { title: string }; clicks: number }
) {
  if (first.clicks === second.clicks) {
    return "Both videos earned the same number of clicks."
  }

  const lead = first.clicks > second.clicks ? first : second

  return lead.post.title + " earned " + Math.abs(first.clicks - second.clicks).toLocaleString() + " more clicks."
}
