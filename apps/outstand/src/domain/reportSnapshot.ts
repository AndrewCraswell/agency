import type { DeliverySnapshot, Post, Organization } from "./model"
import { paidBreakdown } from "./paidMetrics.ts"
import { channelPost } from "./posts.ts"
import { dailyReach, monthLabel, rankedPosts, previousMonthLabel, periodStart, totals } from "./reports.ts"
import { reportPosts } from "./reportSettings.ts"
import { publishedOn } from "./scheduling.ts"

export function measurementPeriod(posts: Post[], rows: Organization["metrics"], period?: string, baseline?: string) {
  const records = new Map(posts.map((post) => [post.id, post]))

  const dated: { result: Organization["metrics"][number]; date: Date }[] = []

  for (const result of rows) {
    const post = records.get(result.post)

    if (!post || post.workspaceId !== result.workspaceId || !publishedOn(post, result.channel)) {
      continue
    }

    const date = new Date(result.source === "boost" ? Object.keys(result.dailyReach ?? {})[0] + "T12:00" : post.date)

    if (Number.isFinite(date.getTime())) {
      dated.push({ result, date })
    }
  }

  dated.sort((a, b) => a.date.getTime() - b.date.getTime())
  const grouped = new Map<string, Organization["metrics"]>()
  const labels = new Map<number, string>()

  for (const { result, date } of dated) {
    const key = date.getFullYear() * 12 + date.getMonth()
    const month = labels.get(key) ?? monthLabel(date)
    labels.set(key, month)
    const group = grouped.get(month) ?? []
    group.push(result)
    grouped.set(month, group)
  }

  const months = [...grouped.keys()].reverse()
  const selected = period && monthLabel(periodStart(period)) === period ? period : undefined
  const history = selected ? months.filter((name) => periodStart(name) < periodStart(selected)) : []
  let prior = selected ? previousMonthLabel(selected) : undefined

  if (
    baseline &&
    selected &&
    monthLabel(periodStart(baseline)) === baseline &&
    periodStart(baseline) < periodStart(selected)
  ) {
    prior = baseline
  }

  return {
    months,
    history,
    selected,
    metrics: selected ? (grouped.get(selected) ?? []) : dated.map(({ result }) => result),
    prior,
    previous: prior ? grouped.get(prior) : undefined
  }
}

export function topPosts(posts: Post[], rows: Organization["metrics"]) {
  return rankedPosts(posts, rows)
    .slice(0, 4)
    .map(({ post, reach }) => {
      const best = rows.filter((row) => row.post === post.id).sort((a, b) => b.reach - a.reach)[0]
      const visible = channelPost(post, best.channel)

      return {
        title: post.title,
        format: formatName(visible),
        asset: visible.asset,
        reach
      }
    })
}

export function deliveryTotals(w: Pick<Organization, "posts" | "workspaces">, workspaceId: string, period: string) {
  const posts = reportPosts(w.posts, { workspaceId, period })
  const targets = w.workspaces.find((c) => c.id === workspaceId)?.commitments?.filter((c) => c.period === "Month") ?? []
  const names = new Set([...targets.map((c) => c.name), ...posts.flatMap((p) => p.channels)])
  const published = posts.filter((p) => p.status === "Published")
  const formats = { Social: 0, Article: 0, Text: 0 }

  for (const post of published) {
    formats[post.format]++
  }

  const rows = Array.from(names, (name) => {
    const matches = posts.filter(
      (p) => p.channels.includes(name) || p.format === (name === "Blog article" ? "Article" : name)
    )

    const goal = targets.find((c) => c.name === name)?.count ?? matches.length

    return {
      name,
      goal,
      published: matches.filter((p) => (p.channels.includes(name) ? publishedOn(p, name) : p.status === "Published"))
        .length,
      pending: matches.filter((p) => p.status === "In review").length
    }
  })

  const videos = published.filter((p) => p.format === "Social" && p.video).length

  return { planned: posts.length, published: published.length, formats, videos, rows }
}

export function reportDelivery(
  w: Pick<Organization, "posts" | "workspaces">,
  report: Organization["reports"][number]
): DeliverySnapshot | undefined {
  if (report.snapshot || report.sentAt) {
    return report.snapshot?.delivery
  }

  return deliveryTotals(w, report.workspaceId, report.period)
}

export function comparisonPeriod(period: string, months?: string | number) {
  return previousMonthLabel(period, Number(months) || 1)
}

export function captureResults(
  w: Pick<Organization, "posts" | "metrics" | "workspaces" | "paidMetrics">,
  workspaceId: string,
  period: string,
  capturedAt: string,
  baseline?: string
) {
  const posts = w.posts.filter((p) => p.workspaceId === workspaceId)

  const { selected, metrics, previous, prior } = measurementPeriod(
    posts,
    w.metrics.concat(w.paidMetrics ?? []).filter((row) => row.workspaceId === workspaceId),
    period,
    baseline
  )

  if (!selected || !metrics.length) {
    return undefined
  }

  const paid = paidBreakdown(metrics)
  const promoted = new Set(metrics.filter((m) => m.boost).map((m) => m.post))

  const channels = [...new Set(metrics.map((row) => row.channel))].map((name) => ({
    name,
    ...totals(metrics.filter((row) => row.channel === name))
  }))

  return {
    capturedAt,
    channels,
    paid,
    priorPeriod: previous ? prior : undefined,
    boost: paid
      ? {
          spendUsd: paid.spendUsd,
          reach: paid.reach,
          title:
            promoted.size === 1 ? posts.find((p) => promoted.has(p.id))?.title || "promoted post" : "promoted posts"
        }
      : undefined,
    ...totals(metrics),
    dailyReach: dailyReach(metrics, period),
    previous:
      previous && prior
        ? { ...totals(previous), paid: paidBreakdown(previous), dailyReach: dailyReach(previous, prior) }
        : undefined,
    topPosts: topPosts(posts, metrics),
    delivery: deliveryTotals(w, workspaceId, period)
  }
}

export function formatName(post: Post) {
  if (post.video) {
    return "Video"
  }

  if (post.format !== "Social") {
    return post.format
  }

  if (!post.asset) {
    return "Text"
  }

  return post.gallery?.length ? "Carousel" : "Photo"
}

export function percent(value: number, total: number) {
  return total ? ((value * 100) / total).toFixed(1) + "%" : "—"
}

export function videoResults(posts: Post[], rows: Organization["metrics"]) {
  return rankedPosts(
    posts.filter((p) => p.video),
    rows
  )
}
