import type { HostAccount } from "@better-apps/refracto/contracts/hostAccounts"
import { eq, lt } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { attempted } from "./attempted.ts"
import { renewals } from "./database/schema.ts"
import type { D1Database } from "./organizationRecords.ts"
import { sealWith } from "./sealed.ts"

/** Longer than a service may take to answer. After that, whoever wanted to renew the connection is gone. */
const TURN_LIFE_MS = 15_000

/** Requests that left with the old cookie arrive within this time. */
const RESULT_LIFE_MS = 10 * 60_000

const LONGEST_WAIT_MS = 2000

/**
 * How long to wait each time before looking for the result of another computer. Together they are longer than a turn, so
 * everyone gets a slow answer too, or the turn of someone who is gone.
 */
const WAITS_MS = [0, 100, 200, 400, 800, 1500].concat(
  Array.from({ length: Math.ceil(TURN_LIFE_MS / LONGEST_WAIT_MS) }, () => LONGEST_WAIT_MS)
)

/** Swaps a key that works once. Everyone who comes with the same key gets the same answer. */
export type RenewOnce = (key: string, renew: () => Promise<HostAccount | null>) => Promise<HostAccount | null>

/**
 * A Worker runs on many computers, and two of them can get the same old cookie at once. The database gives one of them the turn,
 * and hands its result to the others. The result is encrypted with the old key, which is only in the person's own cookie, so
 * nobody can use what is in the database.
 */
export function sharedRenewals(database: D1Database): RenewOnce {
  const orm = drizzle(database, { casing: "snake_case" })

  async function takeTurn(id: string) {
    const isThis = eq(renewals.id, id)
    const now = Date.now()

    const [, turns, [renewal]] = await orm.batch([
      orm.delete(renewals).where(lt(renewals.endsAt, new Date(now))),
      orm
        .insert(renewals)
        .values({ id, endsAt: new Date(now + TURN_LIFE_MS) })
        .onConflictDoNothing()
        .returning({ id: renewals.id }),
      orm.select({ result: renewals.result }).from(renewals).where(isThis)
    ])

    return { isOurs: turns.length > 0, result: renewal?.result ?? null }
  }

  return async function renewOnce(key, renew) {
    const id = await fingerprint(key)
    const box = sealWith(key, "renewed account")
    const isThis = eq(renewals.id, id)

    for (const wait of WAITS_MS) {
      await new Promise((resolve) => setTimeout(resolve, wait))
      const { isOurs, result } = await takeTurn(id)

      if (result) {
        return JSON.parse((await box.open(result, id)) ?? "null")
      }

      if (isOurs) {
        const next = await attempted(renew())

        if (next instanceof Error) {
          // The key still works, so the next one can try right away.
          await attempted(orm.delete(renewals).where(isThis).execute())
          throw next
        }

        const sealed = await box.seal(JSON.stringify(next), id)
        const endsAt = new Date(Date.now() + RESULT_LIFE_MS)
        const saved = await attempted(orm.update(renewals).set({ result: sealed, endsAt }).where(isThis).execute())

        if (saved instanceof Error) {
          console.error("A renewed connection couldn’t be shared.", saved)
        }

        return next
      }
    }

    throw new Error("Another computer is still renewing this connection.")
  }
}

/** Leads to the result, but not back to the key. */
async function fingerprint(key: string): Promise<string> {
  return Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key))).toString("base64url")
}
