import { z } from "zod"
import type { Observation } from "../../domain/analytics"
import type { Organization, Post } from "../../domain/model"
import { localDate, plusDays } from "../../domain/posts.ts"

const count = z.number().int().nonnegative()

const highlight = z.object({
  channel: z.string(),
  reach: z.array(count),
  engagements: count,
  clicks: count,
  impressions: count.optional(),
  boost: z.object({ reach: z.array(count), spendUsd: z.number().nonnegative() }).optional()
})

export type Highlight = z.infer<typeof highlight>

const archive = z.array(
  z.object({
    workspaceId: z.string(),
    post: z.string(),
    channel: z.string(),
    index: count,
    channelIndex: count,
    followers: count,
    highlight: highlight.optional()
  })
)

// Capture the demo source identities once. Refresh never invents results for a post added by a user.
export function seedAnalytics(organization: Organization, highlights: Map<Post, Highlight[]>) {
  const source: z.infer<typeof archive> = []

  for (const [index, p] of organization.posts.entries()) {
    if (p.status !== "Published") {
      continue
    }

    for (const [channelIndex, channel] of p.channels.entries()) {
      if (p.delivery?.[channel]?.status === "Failed") {
        continue
      }

      const followers = Math.floor(
        (13842 - 965 * organization.workspaces.findIndex((c) => c.id === p.workspaceId)) /
          (1 + ["Instagram", "Facebook", "LinkedIn", "X", "WordPress"].indexOf(channel))
      )

      source.push({
        workspaceId: p.workspaceId,
        post: p.id,
        channel,
        index,
        channelIndex,
        followers,
        highlight: highlights.get(p)?.find((h) => h.channel === channel)
      })
    }
  }

  organization.preferences.sampleAnalytics = JSON.stringify(source)
  const now = new Date()
  organization.metrics = readSample(organization, now).map((row) => ({
    ...row,
    id: crypto.randomUUID(),
    source: "sample",
    importedAt: now.toISOString(),
    reach: Object.values(row.dailyReach).reduce((sum, n) => sum + n, 0)
  }))
}

export function readSample(organization: Organization, now: Date) {
  let records

  try {
    records = archive.parse(JSON.parse(organization.preferences.sampleAnalytics ?? "[]"))
  } catch {
    return []
  }

  const posts = new Map(organization.posts.map((p) => [p.id, p]))
  const today = localDate(now)
  const rows: Observation[] = []

  for (const record of records) {
    const { workspaceId, post, channel, highlight, index, channelIndex, followers } = record
    const p = posts.get(post)

    if (
      !p ||
      p.status !== "Published" ||
      p.workspaceId !== workspaceId ||
      !p.channels.includes(channel) ||
      p.delivery?.[channel]?.status === "Failed" ||
      !p.date
    ) {
      continue
    }

    const published = new Date(p.date)
    const dailyReach: Record<string, number> = {}
    const boosted: Record<string, number> = {}

    for (let d = 0; d < (highlight?.reach.length ?? 30); d++) {
      const date = localDate(plusDays(published, d))

      if (date > today) {
        break
      }

      const views = 12000 + Math.cos(d * 1.7 + index) * 4500 + Math.sin(d * 1.1 + channelIndex) * 2750
      dailyReach[date] = highlight?.reach[d] ?? Math.round(views / (1 + channelIndex + index / 10) / Math.sqrt(d + 1))
      const paid = highlight?.boost?.reach[d]

      if (paid) {
        boosted[date] = paid
      }
    }

    if (!Object.keys(dailyReach).length) {
      continue
    }

    const reach = Object.values(dailyReach).reduce((sum, n) => sum + n, 0)
    rows.push({
      workspaceId,
      post,
      channel,
      observedAt: now.toISOString(),
      dailyReach,
      impressions: highlight?.impressions,
      boost: highlight?.boost ? { dailyReach: boosted, spendUsd: highlight.boost.spendUsd } : null,
      engagements: highlight?.engagements ?? Math.round(reach * 0.057),
      clicks: highlight?.clicks ?? Math.round(reach * 0.009),
      followers
    })
  }

  return rows
}
