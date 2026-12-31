import { z } from "zod"
import { channelVersion } from "../domain/approval.ts"
import { freezeReport, type FrozenReport } from "../domain/clientCopy.ts"
import { workspaceZone } from "../domain/clock.ts"
import { collections, organizationSchema, type Organization } from "../domain/model.ts"
import type { Snapshot } from "./ports"

const fields = ["name", "displayName", "selected"] as const
const names = [...collections, "preferences", "profile", "events"] as const

export type Change = { kind: (typeof names)[number]; id: string; value: unknown; insert?: "first" | "last" }

export type Key = Pick<Change, "kind" | "id">

export type Commit = {
  since: number
  changes: Change[]
  activity: NonNullable<Organization["audit"]>
  withdrawn: string[]
  schedules: { zone: string; post: Organization["posts"][number]; accounts: Organization["accounts"] }[]
  snapshots: { id: string; copy: FrozenReport }[]
  checks: Key[]
  reviews?: {
    post: Organization["posts"][number]
    channels: string[]
    decision: "approve" | "request_changes"
    actor: string
  }[]
  replies?: { id: string; thread: string; workspaceId: string }[]
  reminders?: { post: string; round: string; step: number; recipient: string; subject: string }[]
  guestSession?: string
}

export function resourceChanges(before: Organization, after: Organization, demo: boolean) {
  const changes: Change[] = []

  for (const id of fields) {
    if (before[id] !== after[id]) {
      changes.push({ kind: "profile", id, value: after[id] })
    }
  }

  for (const id of new Set([...Object.keys(before.preferences), ...Object.keys(after.preferences)])) {
    if (before.preferences[id] !== after.preferences[id]) {
      changes.push({ kind: "preferences", id, value: after.preferences[id] ?? null })
    }
  }

  if (before.events !== after.events && JSON.stringify(after.events) !== JSON.stringify(before.events)) {
    const index = after.events.findIndex(
      (event, i) => event === before.events[0] && after.events.slice(i).every((s, j) => s === before.events[j])
    )

    changes.push({ kind: "events", id: "recent", value: index < 0 ? after.events : after.events.slice(0, index) })
  }

  for (const kind of collections) {
    if (before[kind] === after[kind] || (kind === "accounts" && !demo)) {
      continue
    }

    const prior = new Map(before[kind].map((row) => [row.id, row] as const))
    let leading = true

    for (const row of after[kind]) {
      const old = prior.get(row.id)

      if (old) {
        leading = false
      }

      if (!old) {
        changes.push({ kind, id: row.id, value: row, insert: leading ? "first" : "last" })
      } else if (old !== row && JSON.stringify(old) !== JSON.stringify(row)) {
        changes.push({ kind, id: row.id, value: row })
      }

      prior.delete(row.id)
    }

    for (const id of prior.keys()) {
      changes.push({ kind, id, value: null })
    }
  }

  return changes
}

export function commitFor(state: Snapshot, after: Organization, since = state.revision, guestSession?: string): Commit {
  const seen = new Set(state.document.audit?.map((entry) => entry.id))
  const changes = resourceChanges(state.document, after, true)

  const snapshots = after.reports
    .filter((r) =>
      changes.some(
        (c) => (c.kind === "reports" && c.id === r.id) || (c.kind === "preferences" && c.id.endsWith("-" + r.id))
      )
    )
    .map((r) => ({ id: r.id, copy: freezeReport(after, r) }))

  const checks: Key[] = snapshots.map(({ id }) => ({ kind: "reports", id }))

  const previous = new Map(state.document.posts.map((post) => [post.id, post]))
  const current = new Map(after.posts.map((post) => [post.id, post]))

  const withdrawn = changes.flatMap(({ kind, id }) => {
    if (kind !== "posts") {
      return []
    }

    const old = previous.get(id)

    if (!old) {
      return []
    }

    const post = current.get(id)

    if (!post || !["Approved", "Scheduled", "On hold"].includes(post.status)) {
      return [id]
    }

    if (old.status === "Scheduled" && post.status === "Approved") {
      return [id]
    }

    if (
      old.date !== post.date ||
      old.channels.some(
        (channel) => !post.channels.includes(channel) || channelVersion(old, channel) !== channelVersion(post, channel)
      )
    ) {
      return [id]
    }

    return []
  })

  const schedules = after.posts
    .filter((post) => {
      if (post.status !== "Scheduled" || !post.date) {
        return false
      }

      const old = previous.get(post.id)

      return (
        old?.status !== "Scheduled" ||
        withdrawn.includes(post.id) ||
        post.revision !== old.revision ||
        workspaceZone(state.document.preferences, post.workspaceId) !==
          workspaceZone(after.preferences, post.workspaceId)
      )
    })
    .map((post) => ({
      zone: workspaceZone(after.preferences, post.workspaceId),
      post,
      accounts: after.accounts.filter((a) => a.workspaceId === post.workspaceId)
    }))

  return {
    since,
    changes,
    withdrawn,
    schedules,
    replies: after.conversations.flatMap((chat) => {
      const pending = chat.pendingReply

      if (
        !pending ||
        pending.state !== "Queued" ||
        state.document.conversations.find((t) => t.id === chat.id)?.pendingReply?.id === pending.id
      ) {
        return []
      }

      return [{ id: pending.id, thread: chat.id, workspaceId: chat.workspaceId }]
    }),
    snapshots,
    checks,
    activity: (after.audit ?? []).filter((entry) => !seen.has(entry.id)),
    guestSession
  }
}

export function applyChanges(visible: Organization, changes: Change[], demo: boolean) {
  const next = {
    ...visible,
    preferences: { ...visible.preferences },
    audit: undefined,
    accounts: demo ? visible.accounts : []
  }

  const seen = new Set<string>()
  const leading = new Map<string, number>()

  for (const { kind, id, value, insert } of changes) {
    const key = kind + "/" + id

    if (seen.has(key) || (!demo && kind === "accounts")) {
      return
    }

    seen.add(key)

    if (kind === "preferences") {
      const parsed = z.string().nullable().safeParse(value)

      if (insert || !parsed.success) {
        return
      }

      if (parsed.data === null) {
        delete next.preferences[id]
      } else {
        next.preferences[id] = parsed.data
      }
    } else if (kind === "profile") {
      if (insert || !fields.some((field) => field === id) || !z.string().safeParse(value).success) {
        return
      }

      Object.assign(next, { [id]: value })
    } else if (kind === "events") {
      if (id !== "recent" || insert || !Array.isArray(value)) {
        return
      }

      next.events = [...value, ...visible.events].slice(0, 150)
    } else {
      const rows: { id: string }[] = next[kind].slice()
      const i = rows.findIndex((row) => row.id === id)

      if (i < 0 !== Boolean(insert)) {
        return
      }

      if (value === null) {
        if (insert) {
          return
        }

        rows.splice(i, 1)
      } else {
        const row = z.looseObject({ id: z.literal(id) }).safeParse(value)

        if (!row.success) {
          return
        }

        const position = leading.get(kind) ?? 0

        if (insert === "first") {
          leading.set(kind, position + 1)
        }

        const index = insert === "first" ? position : rows.length
        rows.splice(insert ? index : i, insert ? 0 : 1, row.data)
      }

      Object.assign(next, { [kind]: rows })
    }
  }

  const result = organizationSchema.safeParse(next)

  return result.success ? result.data : undefined
}
