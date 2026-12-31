import { z } from "zod"
import type { Organization } from "../domain/model"

const ids = z.array(z.string())

export const refreshOrder = z.object({
  revision: z.number().int().nonnegative(),
  posts: ids.optional(),
  media: ids.optional(),
  conversations: ids.optional(),
  metrics: ids.optional()
})

type Entry = { id: string }

type Order = z.infer<typeof refreshOrder>

export function changedRows(document: Organization, revision: number, versions: { kind: string; id: string }[]) {
  const order: Order = { revision }

  function select<T extends Entry>(kind: Exclude<keyof Order, "revision">, rows: T[]) {
    const updates = versions.filter((v) => v.kind === kind)

    if (!updates.length) {
      return []
    }

    const changed = new Set(updates.map((row) => row.id))
    order[kind] = rows.map((row) => row.id)

    return rows.filter((row) => changed.has(row.id))
  }

  return {
    order,
    document: {
      ...document,
      posts: select("posts", document.posts),
      media: select("media", document.media),
      conversations: select("conversations", document.conversations),
      metrics: select("metrics", document.metrics)
    }
  }
}

export function restoreRows(before: Organization, document: Organization, order: Order) {
  function merge<T extends Entry>(existing: T[], changed: T[], keys?: string[]) {
    if (!keys) {
      return existing
    }

    const rows = new Map(existing.map((row) => [row.id, row]))

    for (const row of changed) {
      rows.set(row.id, row)
    }

    return keys.map((key) => {
      const row = rows.get(key)

      if (!row) {
        throw new Error("The workspace changed. Reload to get the latest version.")
      }

      return row
    })
  }

  return {
    ...document,
    posts: merge(before.posts, document.posts, order.posts),
    media: merge(before.media, document.media, order.media),
    conversations: merge(before.conversations, document.conversations, order.conversations),
    metrics: merge(before.metrics, document.metrics, order.metrics)
  }
}
