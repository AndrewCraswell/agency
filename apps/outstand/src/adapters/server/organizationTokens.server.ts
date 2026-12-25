import { and, eq, gt, lte } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { hash } from "../../application/deliveryPolicy.ts"
import { organizationTokens, session as sessions, user } from "../../db/schema.ts"

export async function issueToken(db: D1Database, session: string, scope: string) {
  const token = crypto.randomUUID() + crypto.randomUUID()
  const expires = Date.now() + 3600000
  const orm = drizzle(db)
  await orm.batch([
    orm.delete(organizationTokens).where(lte(organizationTokens.expires, Date.now())),
    orm.insert(organizationTokens).values({ digest: await hash(token), session, scope, expires })
  ])

  return Response.json(
    { token, expiresAt: new Date(expires).toISOString() },
    { status: 201, headers: { "Cache-Control": "private, no-store" } }
  )
}

export async function resolveToken(db: D1Database, header: string) {
  const token = /^Bearer ([a-f0-9-]{72})$/i.exec(header)?.[1]

  if (!token) {
    return
  }

  const now = Date.now()

  const row = await drizzle(db)
    .select({ session: sessions.id, id: user.id, email: user.email, name: user.name, scope: organizationTokens.scope })
    .from(organizationTokens)
    .innerJoin(sessions, eq(sessions.id, organizationTokens.session))
    .innerJoin(user, eq(user.id, sessions.userId))
    .where(
      and(
        eq(organizationTokens.digest, await hash(token)),
        gt(sessions.expiresAt, new Date(now)),
        gt(organizationTokens.expires, now)
      )
    )
    .get()

  if (row) {
    return { user: row, session: { id: row.session }, scope: row.scope }
  }
}
