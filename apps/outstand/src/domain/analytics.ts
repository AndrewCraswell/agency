import { z } from "zod"
import { workspaceZone } from "./clock.ts"
import type { Organization } from "./model"
import { monthLabel } from "./reports.ts"
import { publishedOn } from "./scheduling.ts"

const id = z.string().min(1).max(150)
const count = z.number().int().min(0).max(1_000_000_000_000)
const series = z.record(z.iso.date(), count)

export const measurement = z.strictObject({
  workspaceId: id,
  post: id,
  channel: id,
  observedAt: z.iso.datetime(),
  dailyReach: series,
  lifetimeReach: count.optional(),
  engagements: count,
  clicks: count,
  followers: count,
  impressions: count.optional(),
  boost: z.strictObject({ dailyReach: series, spendUsd: z.number().min(0).max(1_000_000_000) }).nullish()
})

export const measurements = z.array(measurement).min(1).max(1000)

export type Observation = z.infer<typeof measurement>

const scope = { revision: z.number().int().nonnegative(), workspaceId: id.optional(), channel: id.optional() }

export const syncRequest = z.discriminatedUnion("source", [
  z.strictObject({ ...scope, source: z.literal("file"), rows: measurements }),
  z.strictObject({ ...scope, source: z.literal("sample") })
])

export type AnalyticsSync = z.infer<typeof syncRequest>

export type AccountObservation = z.infer<typeof accountObservation>

export const accountObservation = measurement.extend({ accountId: id })

export function bestTime(w: Organization, rows: Organization["metrics"]) {
  const posts = new Map(w.posts.map((post) => [post.id, post]))
  const hours = new Map<number, { posts: Set<string>; reach: number; engagements: number }>()

  for (const row of rows) {
    const post = posts.get(row.post)

    if (
      !post ||
      post.workspaceId !== row.workspaceId ||
      !row.reach ||
      !publishedOn(post, row.channel) ||
      !/^\d{4}-\d\d-\d\dT\d\d:/.test(post.date)
    ) {
      continue
    }

    const hour = /(?:Z|[+-]\d\d:\d\d)$/.test(post.date)
      ? Number(
          new Intl.DateTimeFormat("en-US", {
            timeZone: workspaceZone(w.preferences, post.workspaceId),
            hour: "numeric",
            hourCycle: "h23"
          }).format(new Date(post.date))
        )
      : Number(post.date.slice(11, 13))

    const slot = hours.get(hour) ?? { posts: new Set<string>(), reach: 0, engagements: 0 }
    slot.posts.add(row.post)
    slot.reach += row.reach
    slot.engagements += row.engagements
    hours.set(hour, slot)
  }

  const candidates = [...hours.entries()]
    .filter(([, s]) => s.posts.size >= 2)
    .sort((a, b) => b[1].engagements / b[1].reach - a[1].engagements / a[1].reach || a[0] - b[0])

  if (candidates.length < 2) {
    return
  }

  const [hour, result] = candidates[0]

  return { hour, posts: result.posts.size, rate: result.engagements / result.reach }
}

export function coverage(w: Organization, rows: Organization["metrics"], period?: string, channel?: string) {
  const measured = new Set(rows.map((row) => JSON.stringify([row.workspaceId, row.post, row.channel])))
  let eligible = 0
  let covered = 0

  for (const post of w.posts) {
    if (
      !post.date ||
      (w.selected && post.workspaceId !== w.selected) ||
      (period && monthLabel(new Date(post.date)) !== period)
    ) {
      continue
    }

    for (const target of new Set(post.channels)) {
      if ((channel && target !== channel) || !publishedOn(post, target)) {
        continue
      }

      eligible++

      if (measured.has(JSON.stringify([post.workspaceId, post.id, target]))) {
        covered++
      }
    }
  }

  return { eligible, covered }
}

export const maximumFileSize = 1_000_000

export function observationFile(rows: Organization["metrics"]) {
  return JSON.stringify(
    rows.flatMap((row) => {
      const {
        workspaceId,
        post,
        channel,
        dailyReach,
        lifetimeReach,
        observedAt,
        engagements,
        clicks,
        followers,
        impressions,
        boost
      } = row

      if (!dailyReach || !observedAt) {
        return []
      }

      return [
        {
          workspaceId,
          post,
          channel,
          dailyReach,
          lifetimeReach,
          observedAt,
          engagements,
          clicks,
          followers,
          impressions,
          boost
        }
      ]
    }),
    null,
    2
  )
}

export function freshness(rows: Organization["metrics"]) {
  const times = rows.flatMap((r) => (r.observedAt ? [Date.parse(r.observedAt)] : []))
  const oldest = times.length === rows.length && times.length ? new Date(Math.min(...times)) : undefined
  const imported = rows.flatMap((r) => (r.importedAt ? [Date.parse(r.importedAt)] : []))

  return { oldest, lastImport: imported.length ? new Date(Math.max(...imported)) : undefined }
}
