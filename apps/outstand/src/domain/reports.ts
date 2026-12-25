import type { Organization } from "./model"

export function monthLabel(date: Date) {
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric" })
}

const monthNames = Array.from({ length: 12 }, (_, i) =>
  new Date(2000, i, 1).toLocaleDateString("en-US", { month: "long" })
)

export function periodStart(period: string) {
  const [name, year] = period.split(" ")

  const index = monthNames.indexOf(name)

  return index === -1 ? new Date(Number.NaN) : new Date(Number(year), index, 1)
}

export function previousMonthLabel(period: string) {
  const start = periodStart(period)

  return monthLabel(new Date(start.getFullYear(), start.getMonth() - 1, 1))
}

export function dailyReach(rows: Organization["metrics"], period: string) {
  const start = periodStart(period)

  if (!Number.isFinite(start.getTime())) {
    return []
  }

  const length = new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate()
  const prefix = String(start.getFullYear()) + "-" + String(start.getMonth() + 1).padStart(2, "0") + "-"
  const days = Array<number | null>(length).fill(null)

  for (const row of rows) {
    for (const [date, value] of Object.entries(row.dailyReach ?? {})) {
      if (!date.startsWith(prefix)) {
        continue
      }

      const i = Number(date.slice(8)) - 1

      if (Number.isInteger(i) && i >= 0 && i < length) {
        days[i] = (days[i] ?? 0) + value
      }
    }
  }

  return days
}

export function comparison(value: number, prior: number) {
  if (value === prior) {
    return "No change"
  }

  if (!prior) {
    return "+" + value.toLocaleString() + " from zero"
  }

  return Intl.NumberFormat("en-US", { style: "percent", signDisplay: "exceptZero", maximumFractionDigits: 1 }).format(
    (value - prior) / prior
  )
}

export function totals(rows: Organization["metrics"]) {
  const followers = new Map<string, Organization["metrics"][number]>()
  let reach = 0
  let engagements = 0
  let clicks = 0

  for (const row of rows) {
    reach += row.reach
    engagements += row.engagements
    clicks += row.clicks
    const key = JSON.stringify([row.workspaceId, row.channel])
    const prior = followers.get(key)

    if (!prior || !prior.observedAt || (row.observedAt && Date.parse(row.observedAt) >= Date.parse(prior.observedAt))) {
      followers.set(key, row)
    }
  }

  return { reach, engagements, clicks, followers: [...followers.values()].reduce((sum, row) => sum + row.followers, 0) }
}

export function rankedPosts(posts: Organization["posts"], rows: Organization["metrics"]) {
  const groups = new Map<string, Organization["metrics"]>()

  for (const row of rows) {
    const values = groups.get(row.post)

    if (values) {
      values.push(row)
    } else {
      groups.set(row.post, [row])
    }
  }

  return posts
    .flatMap((post) => {
      const matches = groups.get(post.id)

      return matches ? [{ post, ...totals(matches) }] : []
    })
    .sort((a, b) => b.reach - a.reach)
}

export function byChannel(rows: Organization["metrics"]) {
  return [...new Set(rows.map((r) => r.channel))]
    .map((channel) => ({ channel, ...totals(rows.filter((row) => row.channel === channel)) }))
    .sort((a, b) => b.reach - a.reach)
}

export function metricsCsv(rows: Organization["metrics"]) {
  const field = (text: string) => '"' + (/^[\s=+@-]/.test(text) ? "'" : "") + text.replaceAll('"', '""') + '"'

  return [
    "Channel,Reach,Engagements,Clicks,Workspace ID,Post ID",
    ...rows.map((row) =>
      [field(row.channel), row.reach, row.engagements, row.clicks, field(row.workspaceId), field(row.post)].join(",")
    )
  ].join("\r\n")
}

export function reachByDate(metrics: Organization["metrics"], cumulative: boolean) {
  const daily = new Map<string, number>()

  for (const metric of metrics) {
    for (const [date, value] of Object.entries(metric.dailyReach ?? {})) {
      daily.set(date, (daily.get(date) ?? 0) + value)
    }
  }

  let total = 0
  const chart = []

  for (const date of Array.from(daily.keys()).sort()) {
    const value = daily.get(date) ?? 0
    total += value
    chart.push({
      date: new Date(date + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      reach: cumulative ? total : value
    })
  }

  return chart
}
