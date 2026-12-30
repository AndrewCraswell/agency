import { and, eq, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { commitFor } from "../../application/resourceChanges.ts"
import { observations, organizations } from "../../db/schema.ts"
import { accountObservation, type AccountObservation, type Observation } from "../../domain/analytics.ts"
import { applyAnalytics } from "../../domain/measurements.ts"
import { publishedOn } from "../../domain/scheduling.ts"
import { accountFor } from "./accountSource.server.ts"
import { organizationRepository } from "./organizationRepository.server.ts"
import { prepared } from "./prepared.server.ts"
import { resourceStatements, guard } from "./transactions.server.ts"

export function aggregateObservations(rows: AccountObservation[]): Observation {
  const latest = new Map<string, AccountObservation>()

  for (const row of rows) {
    const prior = latest.get(row.accountId)

    if (!prior || Date.parse(row.observedAt) > Date.parse(prior.observedAt)) {
      latest.set(row.accountId, row)
    }
  }

  const values = [...latest.values()]
  const { workspaceId, post, channel } = values[0]
  const dailyReach: Record<string, number> = {}
  const paid: Record<string, number> = {}
  let spendUsd = 0
  const lifetime = values.some((r) => r.lifetimeReach !== undefined)

  const reach = values.reduce(
    (total, r) => total + (r.lifetimeReach ?? Object.values(r.dailyReach).reduce((sum, n) => sum + n, 0)),
    0
  )

  for (const row of values) {
    for (const [day, amount] of Object.entries(row.dailyReach)) {
      dailyReach[day] = (dailyReach[day] ?? 0) + amount
    }

    if (row.boost) {
      for (const [day, amount] of Object.entries(row.boost.dailyReach)) {
        paid[day] = (paid[day] ?? 0) + amount
      }

      spendUsd += row.boost.spendUsd
    }
  }

  const sum = (key: "engagements" | "followers" | "clicks" | "impressions") =>
    values.reduce((total, row) => total + (row[key] ?? 0), 0)

  const observedAt = new Date(Math.max(...values.map((r) => Date.parse(r.observedAt)))).toISOString()
  let boost: Observation["boost"]

  if (!values.some((r) => r.boost === undefined)) {
    boost = values.some((r) => r.boost) ? { dailyReach: paid, spendUsd } : null
  }

  return {
    workspaceId,
    post,
    channel,
    dailyReach: lifetime ? {} : dailyReach,
    lifetimeReach: lifetime ? reach : undefined,
    observedAt,
    engagements: sum("engagements"),
    followers: sum("followers"),
    clicks: sum("clicks"),
    impressions: values.every((r) => r.impressions !== undefined) ? sum("impressions") : undefined,
    boost: lifetime ? undefined : boost
  }
}

export async function ingest(db: D1Database, organizationId: string, payload: string, now: Date) {
  const row = accountObservation.parse(JSON.parse(payload))
  const { workspaceId, channel, post, observedAt, accountId } = row
  const account = await accountFor(db, organizationId, workspaceId, accountId, post)

  if (!account || account.platform !== channel || account.state !== "Connected") {
    return []
  }

  const orm = drizzle(db)

  const state = await organizationRepository(db, organizationId, undefined, {
    resource: "posts",
    id: post,
    workspaceId,
    selected: ["posts", "metrics"]
  }).open("", false)

  const current = state.document.posts[0]

  if (!current || !publishedOn(current, channel)) {
    return []
  }

  const items = await orm
    .select({ data: observations.data })
    .from(observations)
    .where(
      and(
        eq(observations.organizationId, organizationId),
        eq(observations.workspaceId, workspaceId),
        eq(observations.post, post)
      )
    )

  const history = items
    .map((item) => accountObservation.parse(JSON.parse(item.data)))
    .filter((item) => item.channel === channel)

  const aggregate = aggregateObservations([...history, row])
  const document = state.document
  const original = document.metrics.find((m) => m.post === post && m.channel === channel)
  // Two accounts can report at the same instant. Validate the new aggregate independently of the previous aggregate.
  const input = { ...document, metrics: document.metrics.filter((m) => m !== original) }
  const result = applyAnalytics(input, { source: "account", rows: [aggregate], channel, workspaceId }, now, () => [])

  if (result.error !== undefined) {
    throw new Error(result.error)
  }

  const metric = result.document.metrics.find((m) => m.post === post && m.channel === channel)

  if (!metric) {
    throw new Error("Missing measurement")
  }

  if (original) {
    metric.id = original.id
  }

  const batch = commitFor(state, {
    ...document,
    metrics: original ? document.metrics.map((m) => (m === original ? metric : m)) : result.document.metrics
  })

  batch.checks.push({ kind: "posts", id: post })

  return [
    guard(db, sql`exists(select 1 from ${organizations} where id=${organizationId} and revision=${state.revision})`),
    prepared(
      db,
      orm
        .insert(observations)
        .values({ organizationId, workspaceId, accountId, post, observedAt, data: JSON.stringify(row) })
    ),
    ...resourceStatements(db, organizationId, batch)
  ]
}
