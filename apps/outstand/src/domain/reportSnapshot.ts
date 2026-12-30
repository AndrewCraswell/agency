import type { DeliverySnapshot, Post, Organization } from "./model"
import { channelPost } from "./posts.ts"
import { dailyReach, monthLabel, rankedPosts, previousMonthLabel, periodStart, totals } from "./reports.ts"
import { reportPosts } from "./reportSettings.ts"
import { publishedOn } from "./scheduling.ts"

export function measurementPeriod(posts: Post[], rows: Organization["metrics"], period?: string, baseline?: string) {
  const dates = new Map<string, { post: Post; date: Date }>()

  for (const post of posts) {
    if (post.date) {
      dates.set(post.id, { post, date: new Date(post.date) })
    }
  }

  const measured = rows
    .filter((row) => {
      const entry = dates.get(row.post)

      return entry && entry.post.workspaceId === row.workspaceId && publishedOn(entry.post, row.channel)
    })
    .toSorted((a, b) => Number(dates.get(a.post)?.date) - Number(dates.get(b.post)?.date))

  const grouped = new Map<string, Organization["metrics"]>()

  for (const result of measured) {
    const date = dates.get(result.post)?.date

    if (!date) {
      continue
    }

    const key = monthLabel(date)
    const group = grouped.get(key) ?? []
    group.push(result)
    grouped.set(key, group)
  }

  const months = [...grouped.keys()].reverse()
  const selected = period && monthLabel(periodStart(period)) === period ? period : undefined
  const history = selected ? months.filter((name) => periodStart(name) < periodStart(selected)) : []
  let prior = selected ? previousMonthLabel(selected) : undefined

  if (baseline && history.includes(baseline)) {
    prior = baseline
  }

  return {
    months,
    history,
    selected,
    metrics: selected ? (grouped.get(selected) ?? []) : measured,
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

export function captureResults(
  w: Pick<Organization, "posts" | "metrics" | "workspaces">,
  workspaceId: string,
  period: string,
  capturedAt: string
) {
  const posts = w.posts.filter((p) => p.workspaceId === workspaceId)

  const { selected, metrics, previous, prior } = measurementPeriod(
    posts,
    w.metrics.filter((row) => row.workspaceId === workspaceId),
    period
  )

  if (!selected || !metrics.length) {
    return undefined
  }

  const boosts = metrics.flatMap((row) => (row.boost ? [{ ...row.boost, post: row.post }] : []))

  const channels = [...new Set(metrics.map((row) => row.channel))].map((name) => ({
    name,
    ...totals(metrics.filter((row) => row.channel === name))
  }))

  return {
    capturedAt,
    channels,
    boost: boosts.length
      ? {
          title:
            boosts.length === 1
              ? posts.find((post) => post.id === boosts[0].post)?.title || "promoted post"
              : "promoted posts",
          spendUsd: boosts.reduce((sum, row) => sum + row.spendUsd, 0),
          reach: boosts.reduce((sum, row) => sum + Object.values(row.dailyReach).reduce((a, b) => a + b, 0), 0)
        }
      : undefined,
    ...totals(metrics),
    dailyReach: dailyReach(metrics, period),
    previous: previous && prior ? { ...totals(previous), dailyReach: dailyReach(previous, prior) } : undefined,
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
