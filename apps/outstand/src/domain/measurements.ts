import { measurements, type Observation, type AnalyticsSync } from "./analytics.ts"
import type { Organization } from "./model"

type Metric = Organization["metrics"][number]

const identity = (r: Pick<Observation, "post" | "workspaceId" | "channel">) =>
  JSON.stringify([r.workspaceId, r.post, r.channel])

const sum = (daily: Record<string, number>) => Object.values(daily).reduce((total, n) => total + n, 0)

const ordered = (daily: Record<string, number>) =>
  Object.fromEntries(
    Object.keys(daily)
      .sort()
      .map((k) => [k, daily[k]])
  )

function fingerprint(row: Observation | Metric) {
  return JSON.stringify([
    row.engagements,
    row.clicks,
    row.followers,
    row.impressions,
    row.lifetimeReach,
    ordered(row.dailyReach ?? {}),
    row.boost === undefined ? "unknown" : row.boost && [row.boost.spendUsd, ordered(row.boost.dailyReach)]
  ])
}

export function applyAnalytics(
  w: Organization,
  request: AnalyticsSync | { source: "account"; rows: Observation[]; workspaceId: string; channel: string },
  now: Date,
  sample: (w: Organization, now: Date) => Observation[]
) {
  const { workspaceId, channel, source } = request

  const matches = (m: Observation) =>
    (!workspaceId || m.workspaceId === workspaceId) && (!channel || m.channel === channel)

  const raw = source === "sample" ? sample(w, now).filter(matches) : request.rows
  const checked = measurements.safeParse(raw)

  if (!checked.success) {
    return { error: "No valid measurements found. Check the source and try again." }
  }

  const posts = new Map(w.posts.map((p) => [p.id, p]))
  const existing = new Map(w.metrics.map((row) => [identity(row), row]))
  const entries = new Map<string, Observation>()
  const seen = new Map<string, Observation>()

  for (const [i, row] of checked.data.entries()) {
    const post = posts.get(row.post)
    const prefix = "Row " + (i + 1) + " is invalid. "

    if (
      !matches(row) ||
      !post ||
      post.workspaceId !== row.workspaceId ||
      post.status !== "Published" ||
      !post.channels.includes(row.channel) ||
      !post.date ||
      post.delivery?.[row.channel]?.status === "Failed"
    ) {
      return { error: prefix + "Choose a published post for this client and channel." }
    }

    const days = Object.keys(row.dailyReach)
    const end = row.observedAt.slice(0, 10)

    if (
      Date.parse(row.observedAt) > now.getTime() ||
      (row.lifetimeReach === undefined ? !days.length : !!days.length || !!row.boost) ||
      days.some((day) => day < post.date.slice(0, 10) || day > end)
    ) {
      return { error: prefix + "Check the publication date, measurement days and timestamp." }
    }

    if (
      row.boost &&
      Object.entries(row.boost.dailyReach).some(
        ([day, value]) => row.dailyReach[day] === undefined || value > row.dailyReach[day]
      )
    ) {
      return { error: prefix + "Boosted reach must be part of each day’s total reach." }
    }

    const reach = row.lifetimeReach ?? sum(row.dailyReach)

    if (!Number.isSafeInteger(reach) || (row.impressions !== undefined && row.impressions < reach)) {
      return { error: prefix + "Check the daily reach and impression totals." }
    }

    const key = identity(row)
    const observationKey = key + Date.parse(row.observedAt)
    const prior = seen.get(observationKey)

    if (prior && fingerprint(prior) !== fingerprint(row)) {
      return { error: prefix + "Two measurements disagree for the same observation time." }
    }

    seen.set(observationKey, row)
    const other = entries.get(key)

    if (!other || Date.parse(other.observedAt) < Date.parse(row.observedAt)) {
      entries.set(key, row)
    }
  }

  for (const [key, row] of entries) {
    const old = existing.get(key)

    if (source === "sample" && (old?.source === "file" || old?.source === "account")) {
      continue
    }

    if (old?.observedAt && old.source === source) {
      const delay = Date.parse(row.observedAt) - Date.parse(old.observedAt)

      if (delay === 0 && fingerprint(old) !== fingerprint(row)) {
        return { error: "That observation time already has different results. Use a newer timestamp." }
      }

      if (delay <= 0) {
        continue
      }
    }

    existing.set(key, {
      ...row,
      id: old?.id ?? crypto.randomUUID(),
      reach: row.lifetimeReach ?? sum(row.dailyReach),
      source,
      importedAt: now.toISOString()
    })
  }

  return { document: { ...w, metrics: [...existing.values()] } }
}
