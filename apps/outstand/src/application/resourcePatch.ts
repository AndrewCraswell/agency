import { z } from "zod"
import { collections, organizationSchema } from "../domain/model.ts"
import type { Change } from "./resourceChanges.ts"

const identifier = z
  .string()
  .min(1)
  .max(150)
  .refine((id) => !["__proto__", "constructor", "prototype"].includes(id))

const record = z.looseObject({ id: identifier })

const collection = z.strictObject({
  prepend: z.array(record).optional(),
  append: z.array(record).optional(),
  replace: z.array(record).optional(),
  remove: z.array(identifier).optional()
})

const schema = z.strictObject({
  profile: organizationSchema.pick({ name: true, displayName: true, selected: true }).partial().strict().optional(),
  preferences: z.record(identifier, z.string().nullable()).optional(),
  events: organizationSchema.shape.events.optional(),
  workspaces: collection.optional(),
  posts: collection.optional(),
  reports: collection.optional(),
  media: collection.optional(),
  accounts: collection.optional(),
  conversations: collection.optional(),
  metrics: collection.optional(),
  alerts: collection.optional()
})

export function parsePatch(resource: string, body: z.infer<ReturnType<typeof z.json>>) {
  const parsed = schema.safeParse(resource ? { [resource]: body } : body)

  if (!parsed.success) {
    return
  }

  const doc = parsed.data
  const changes: Change[] = []

  for (const kind of collections) {
    const patch = doc[kind]

    if (!patch) {
      continue
    }

    for (const value of patch.prepend ?? []) {
      changes.push({ kind, id: value.id, value, insert: "first" })
    }

    for (const value of patch.append ?? []) {
      changes.push({ kind, id: value.id, value, insert: "last" })
    }

    for (const value of patch.replace ?? []) {
      changes.push({ kind, id: value.id, value })
    }

    for (const id of patch.remove ?? []) {
      changes.push({ kind, id, value: null })
    }
  }

  for (const kind of ["profile", "preferences"] as const) {
    for (const [id, value] of Object.entries(doc[kind] ?? {})) {
      changes.push({ kind, id, value })
    }
  }

  if (doc.events) {
    changes.push({ kind: "events", id: "recent", value: doc.events })
  }

  return changes.length <= 10000 ? changes : undefined
}

export function resourcePatch({ since, changes }: { since: number; changes: Change[] }) {
  const groups = new Map<string, Record<string, Change["value"]>>()

  for (const { kind, id, value, insert } of changes) {
    const group: Record<string, Change["value"]> = groups.get(kind) ?? Object.create(null)
    groups.set(kind, group)

    if (kind === "preferences" || kind === "profile") {
      group[id] = value
      continue
    }

    if (kind === "events") {
      group.recent = value
      continue
    }

    let field = value === null ? "remove" : "replace"

    if (insert) {
      field = insert === "first" ? "prepend" : "append"
    }

    const rows = group[field]
    const item = value === null ? id : value

    if (Array.isArray(rows)) {
      rows.push(item)
    } else {
      group[field] = [item]
    }
  }

  const body = Object.fromEntries(
    Array.from(groups, ([kind, group]) => [kind, kind === "events" ? group.recent : group])
  )

  const name = Object.keys(body)[0]
  const single = groups.size === 1

  return {
    suffix: single ? "/" + name : "",
    body: single ? body[name] : body,
    headers: { "Content-Type": "application/json", "If-Match": '"' + since + '"' }
  }
}
