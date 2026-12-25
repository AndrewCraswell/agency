import { z } from "zod"
import { accountObservation, type AccountObservation } from "../../domain/analytics.ts"
import { channelTransport } from "./channelTransport.ts"

type Publication = {
  post: string
  accountId: string
  platform: string
  channel: string
  published: number
  remoteId: string
  platformPostId: string | null
}

const count = z.number().int().nonnegative().nullable()
const fields = z.object({ reach: count, impressions: count, clicks: count, engagement: count })

const account = z.object({
  profileId: z.string().nullable(),
  accountId: z.string().nullable(),
  metrics: z.object({ followers: count })
})

const identity = z.object({
  profileId: z.string().nullable(),
  platform: z.string(),
  accountId: z.string(),
  platformPostId: z.string().nullable(),
  metrics: fields
})

const at = z.iso.datetime()

const baseline = identity.extend({
  postId: z.string().nullable(),
  lastSyncedAt: at.nullable(),
  syncStatus: z.enum(["synced", "unavailable", "pending"])
})

const change = identity.extend({ syncedAt: at, deleted: z.boolean() })

const feed = z.object({
  data: z.array(change),
  pagination: z.object({ hasMore: z.boolean(), nextCursor: z.string().min(1) })
})

const path = "metrics/posts"

// The feed and baseline use absolute lifetime figures, never daily increments.
export async function readMetrics(
  profileId: string,
  workspaceId: string,
  publications: Publication[],
  now: Date,
  cursor: string | undefined,
  send: typeof fetch
) {
  const api = channelTransport("simulation", send)
  const query = { profileId, metrics: Object.keys(fields.shape).join(",") }
  const rows = new Map<string, AccountObservation>()

  const totals = await api.list("metrics/accounts", account, {
    profileId,
    metrics: "followers",
    groupBy: "account",
    granularity: "total"
  })

  const followers = new Map(
    totals.filter((item) => item.profileId === profileId).map((item) => [item.accountId, item.metrics.followers])
  )

  function collect(row: z.infer<typeof identity>, observedAt: string | null, remoteId?: string | null) {
    if (row.profileId !== profileId || !observedAt || Date.parse(observedAt) > now.getTime()) {
      return
    }

    const target = publications.find(
      (item) =>
        item.accountId === row.accountId &&
        item.platform === row.platform &&
        (item.platformPostId && row.platformPostId
          ? item.platformPostId === row.platformPostId
          : !!remoteId && remoteId === item.remoteId)
    )

    const { reach, engagement, clicks, impressions } = row.metrics
    const following = followers.get(row.accountId)

    if (
      !target ||
      reach === null ||
      engagement === null ||
      clicks === null ||
      following === undefined ||
      following === null
    ) {
      return
    }

    const key = JSON.stringify([target.accountId, target.post])
    rows.set(
      key,
      accountObservation.parse({
        workspaceId,
        post: target.post,
        channel: target.channel,
        accountId: target.accountId,
        observedAt,
        dailyReach: {},
        lifetimeReach: reach,
        engagements: engagement,
        clicks,
        followers: following,
        impressions: impressions ?? undefined
      })
    )
  }

  const read = (changedSince: string) =>
    api.call(path + "?" + new URLSearchParams({ ...query, changedSince }).toString(), feed)

  if (!cursor) {
    cursor = (await read("now")).pagination.nextCursor

    const history = await api.list(path, baseline, {
      ...query,
      syncStatus: "synced",
      fromDate: new Date(now.getTime() - 365 * 86400000).toISOString().slice(0, 10),
      toDate: now.toISOString().slice(0, 10)
    })

    for (const row of history) {
      if (row.syncStatus === "synced") {
        collect(row, row.lastSyncedAt, row.postId)
      }
    }
  }

  for (let page = 0; page < 100; page++) {
    const result = await read(cursor)

    for (const item of result.data) {
      if (!item.deleted) {
        collect(item, item.syncedAt)
      }
    }

    cursor = result.pagination.nextCursor

    if (!result.pagination.hasMore) {
      return { cursor, rows: [...rows.values()] }
    }
  }

  throw new Error("Analytics sync exceeded its page limit.")
}

// The sandbox derives its sample readings from actual simulated publication receipts.
export function localMeasurements(profileId: string, publications: Publication[], now: Date): typeof fetch {
  const time = now.getTime()

  return async (input) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const params = url.searchParams

    if (url.pathname === "/v2/metrics/accounts" && params.get("profileId") === profileId) {
      const values = new Map<string, number>()

      for (const item of publications) {
        const elapsed = Math.max(0, Math.min(168, Math.floor((time - item.published) / 3600000)))
        values.set(item.accountId, (values.get(item.accountId) ?? 0) + Math.floor(elapsed / 6))
      }

      return Response.json({
        data: Array.from(values, ([accountId, followers]) => ({ profileId, accountId, metrics: { followers } })),
        pagination: { hasMore: false, nextCursor: null }
      })
    }

    if (url.pathname !== "/v2/metrics/posts" || params.get("profileId") !== profileId) {
      return new Response(null, { status: 403 })
    }

    const changed = params.get("changedSince")
    const [since, offset] = (changed ?? params.get("cursor") ?? "0").split("/").map(Number)
    const start = offset || 0
    const limit = Number(params.get("limit") ?? 50)

    const data = publications.flatMap(({ remoteId, accountId, platform, platformPostId, published }) => {
      if (
        !platformPostId ||
        changed === "now" ||
        published > time ||
        published < time - 365 * 86400000 ||
        platform === "googlebusiness"
      ) {
        return []
      }

      const elapsed = Math.min(168, Math.floor((time - published) / 3600000))
      const measured = published + elapsed * 3600000

      if (changed && measured <= since) {
        return []
      }

      const reach = 1 + elapsed * 12
      const stamp = new Date(measured).toISOString()

      return [
        {
          profileId,
          accountId,
          platform,
          platformPostId,
          postId: remoteId,
          deleted: false,
          syncedAt: stamp,
          lastSyncedAt: stamp,
          syncStatus: "synced",
          metrics: {
            reach,
            engagement: Math.floor(reach / 9),
            clicks: Math.floor(reach / 28),
            impressions: Math.floor(reach * 1.3)
          }
        }
      ]
    })

    const more = data.length > start + limit
    const end = changed ? String(time) : null
    const nextCursor = more ? since + "/" + (start + limit) : end

    return Response.json({ data: data.slice(start, start + limit), pagination: { hasMore: more, nextCursor } })
  }
}
