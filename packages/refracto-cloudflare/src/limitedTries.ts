import { eq, lte, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { tries } from "./database/schema.ts"
import type { D1Database } from "./organizationRecords.ts"

export interface LimitedTriesOptions {
  database: D1Database
  most: number
  /** How long someone has to wait after the last try that they had. */
  waitMs: number
}

/** Counts in the database, because a Worker runs on many computers. */
export interface LimitedTries {
  /**
   * Counts a try before it happens, so that many at the same moment don't get around the limit. Returns how many seconds
   * someone has to wait, or null when they may try.
   */
  take(key: string): Promise<number | null>
  /** For a try that was right. The wrong ones before it still count. */
  giveBack(key: string): Promise<void>
}

export function limitedTries({ database, most, waitMs }: LimitedTriesOptions): LimitedTries {
  const orm = drizzle(database, { casing: "snake_case" })

  return {
    async take(id) {
      const now = Date.now()

      const [, [entry]] = await orm.batch([
        orm.delete(tries).where(lte(tries.endsAt, new Date(now))),
        orm
          .insert(tries)
          .values({ id, count: 1, endsAt: new Date(now + waitMs) })
          .onConflictDoUpdate({
            target: tries.id,
            set: {
              count: sql`${tries.count} + 1`,
              // Someone who has to wait already doesn't wait longer because they keep trying.
              endsAt: sql`case when ${tries.count} < ${most} then ${now + waitMs} else ${tries.endsAt} end`
            }
          })
          .returning({ count: tries.count, endsAt: tries.endsAt })
      ])

      return entry && entry.count > most ? Math.ceil((entry.endsAt.getTime() - now) / 1000) : null
    },
    async giveBack(id) {
      await orm
        .update(tries)
        .set({ count: sql`${tries.count} - 1` })
        .where(eq(tries.id, id))
    }
  }
}
