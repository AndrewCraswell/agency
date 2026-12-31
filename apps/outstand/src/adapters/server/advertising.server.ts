import { eq, and, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { z } from "zod"
import { hash } from "../../application/deliveryPolicy.ts"
import { promotions } from "../../db/schema.ts"
import { type Advertising, activate, changeAdvertising, advertising, adCommand } from "../../domain/advertising.ts"
import { channelVersion } from "../../domain/approval.ts"
import { canSchedule, type Identity } from "../../domain/identity.ts"
import type { Post, Organization } from "../../domain/model"
import { prepared } from "./prepared.server.ts"
import { atomic, guard, membershipChecks, unchanged } from "./transactions.server.ts"

const payload = z.strictObject({
  workspaceId: z.string().min(1).max(150),
  edit: z.strictObject({ revision: z.number().int().nonnegative(), command: adCommand }).optional()
})

const version = (post: Post, platform: string) => hash(channelVersion(post, platform))

function ledger(db: D1Database, organizationId: string, workspaceId: string) {
  const orm = drizzle(db)
  const scope = and(eq(promotions.organizationId, organizationId), eq(promotions.workspaceId, workspaceId))

  return {
    async read(): Promise<Advertising> {
      const row = await orm.select().from(promotions).where(scope).get()

      return row ? advertising.parse(JSON.parse(row.data)) : { revision: 0, accounts: [], campaigns: [] }
    },
    write(book: Advertising) {
      const values = { revision: book.revision, data: JSON.stringify(book) }

      const query =
        book.revision === 1
          ? orm.insert(promotions).values({ ...values, organizationId, workspaceId })
          : orm
              .update(promotions)
              .set(values)
              .where(and(scope, eq(promotions.revision, book.revision - 1)))

      return [prepared(db, query), guard(db, sql`changes()=1`)]
    }
  }
}

export async function publishedCampaigns(
  db: D1Database,
  organizationId: string,
  post: Post,
  platform: string,
  now: number
) {
  const store = ledger(db, organizationId, post.workspaceId)
  const book = await store.read()

  if (!book.campaigns.length || !activate(book, post, platform, await version(post, platform), now)) {
    return []
  }

  book.revision++

  return store.write(book)
}

export async function advertisingRoute(
  request: Request,
  db: D1Database,
  organizationId: string,
  actor: Identity | undefined,
  revision: number,
  data: Organization
) {
  const parsed = payload.safeParse(await request.json().catch(() => undefined))
  const error = (message: string, status: number) => Response.json({ error: message }, { status })

  if (!parsed.success) {
    return error("Check the account, audience, duration and budget.", 400)
  }

  const { workspaceId, edit } = parsed.data

  if (!canSchedule(actor) || !data.workspaces.some((w) => w.id === workspaceId)) {
    return error("You don’t have access to this client’s ads.", 403)
  }

  const store = ledger(db, organizationId, workspaceId)
  const original = await store.read()

  if (!edit) {
    return Response.json(original)
  }

  const stale = () => error("The account or post changed. Reload the boost panel.", 409)

  if (edit.revision !== original.revision) {
    return stale()
  }

  const next = await changeAdvertising(original, edit.command, {
    workspaceId,
    actor,
    name: actor?.user ?? "sample",
    now: Date.now(),
    data,
    version
  })

  if ("error" in next) {
    return error(next.error, 400)
  }

  const result = await atomic(db, [
    ...membershipChecks(db, actor),
    unchanged(db, organizationId, revision, [
      { kind: "preferences", id: workspaceId + "Require approval for boosts" },
      ...Array.from(new Set(next.campaigns.filter((c) => !c.closed).map((c) => c.post)), (id) => ({
        kind: "posts" as const,
        id
      }))
    ]),
    ...store.write(next)
  ])

  return result ? Response.json(next) : stale()
}
