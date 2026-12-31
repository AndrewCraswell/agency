import { chargeDates, daySpend, type Advertising } from "./advertising.ts"
import { workspaceZone } from "./clock.ts"
import type { Organization } from "./model"
import { publishedOn } from "./scheduling.ts"

type Results = Organization["metrics"]

// Project the ledger at read time. These rows never replace provider observations.
export function paidMetrics(w: Organization, workspaceId: string, book: Advertising, now: number): Results {
  const posts = new Map(w.posts.filter((p) => p.workspaceId === workspaceId).map((p) => [p.id, p]))
  const dates = new Intl.DateTimeFormat("sv-SE", { timeZone: workspaceZone(w.preferences, workspaceId) })
  const rows: Results = []

  for (const campaign of book.campaigns) {
    const channel = book.accounts.find((a) => a.id === campaign.account)?.platform
    const post = posts.get(campaign.post)

    if (!channel || !post || !publishedOn(post, channel)) {
      continue
    }

    const months = new Map<string, { dailyReach: Record<string, number>; cents: number; clicks: number }>()

    for (const [i, at] of chargeDates(campaign, now).entries()) {
      const date = dates.format(at)
      const key = date.slice(0, 7)
      const month = months.get(key) ?? { dailyReach: {}, cents: 0, clicks: 0 }
      const before = daySpend(campaign, i)
      const after = daySpend(campaign, i + 1)
      month.cents += after - before
      month.clicks += Math.floor(after / 50) - Math.floor(before / 50)
      month.dailyReach[date] = (month.dailyReach[date] ?? 0) + (after - before) * 2
      months.set(key, month)
    }

    for (const [key, { dailyReach, cents, clicks }] of months) {
      rows.push({
        id: "boost-" + campaign.id + "-" + key,
        post: post.id,
        workspaceId,
        channel,
        source: "boost",
        followers: 0,
        engagements: 0,
        reach: cents * 2,
        clicks,
        dailyReach,
        boost: { dailyReach, spendUsd: cents / 100, clicks }
      })
    }
  }

  return rows
}

export function paidBreakdown(rows: Results) {
  const boosts = rows.flatMap((row) => (row.boost ? [row.boost] : []))

  if (!boosts.length) {
    return undefined
  }

  const reach = boosts.reduce((total, row) => total + Object.values(row.dailyReach).reduce((sum, n) => sum + n, 0), 0)

  return {
    reach,
    spendUsd: boosts.reduce((sum, row) => sum + Math.round(row.spendUsd * 100), 0) / 100,
    clicks: boosts.every((row) => row.clicks !== undefined)
      ? boosts.reduce((sum, row) => sum + (row.clicks ?? 0), 0)
      : undefined,
    organicReach: rows.every((row) => row.boost !== undefined)
      ? rows.reduce((sum, row) => sum + row.reach, 0) - reach
      : undefined
  }
}
