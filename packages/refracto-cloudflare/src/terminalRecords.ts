import type { TerminalComputer } from "@better-apps/refracto/review/terminalSignIn"
import { and, eq, gt, inArray, lte } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import type { D1Database } from "./companyRecords.ts"
import { terminals, terminalSignIns } from "./database/schema.ts"

type SignInState = (typeof terminalSignIns.$inferSelect)["state"]

interface NewSignIn extends TerminalComputer {
  id: string
  code: string
  endsAt: Date
}

interface FoundSignIn extends TerminalComputer {
  state: SignInState
  endsAt: Date
}

/** What a terminal finds when it asks whether someone has answered. */
type Taken = { state: "approved"; userId: string } | { state: Exclude<SignInState, "approved"> }

/**
 * Keeps the terminals where someone is signed in, and the ones that wait for it. Everything secret comes in here as a
 * fingerprint. What has ended is never found, even when nobody has deleted it yet.
 */
export interface TerminalRecords {
  start(signIn: NewSignIn): Promise<void>
  findByCode(code: string): Promise<FoundSignIn | null>
  /** Works once for each code. Returns whether this was the first answer. */
  answer(code: string, userId: string, isApproved: boolean): Promise<boolean>
  /** Tells once who said yes. Returns null when nothing waits under this ID any more. */
  take(id: string): Promise<Taken | null>
  stop(id: string): Promise<void>
  addTerminal(terminal: typeof terminals.$inferInsert): Promise<void>
  findUser(terminalId: string): Promise<string | null>
  removeTerminal(terminalId: string): Promise<void>
  removeTerminalsOf(userId: string): Promise<void>
}

export function terminalRecords(database: D1Database): TerminalRecords {
  const orm = drizzle(database, { casing: "snake_case" })
  const isOpen = () => gt(terminalSignIns.endsAt, new Date())

  return {
    async start(signIn) {
      const now = new Date()

      await orm.batch([
        orm.delete(terminalSignIns).where(lte(terminalSignIns.endsAt, now)),
        orm.delete(terminals).where(lte(terminals.endsAt, now)),
        orm.insert(terminalSignIns).values(signIn)
      ])
    },
    async findByCode(code) {
      const { computer, system, state, endsAt } = terminalSignIns

      const [found] = await orm
        .select({ computer, system, state, endsAt })
        .from(terminalSignIns)
        .where(and(eq(terminalSignIns.code, code), isOpen()))

      return found ?? null
    },
    async answer(code, userId, isApproved) {
      const answered = await orm
        .update(terminalSignIns)
        .set(isApproved ? { state: "approved", userId } : { state: "declined" })
        .where(and(eq(terminalSignIns.code, code), eq(terminalSignIns.state, "waiting"), isOpen()))
        .returning({ id: terminalSignIns.id })

      return answered.length > 0
    },
    async take(id) {
      const isThis = and(eq(terminalSignIns.id, id), isOpen())

      const [[approved], [left]] = await orm.batch([
        orm
          .delete(terminalSignIns)
          .where(and(isThis, eq(terminalSignIns.state, "approved")))
          .returning({ userId: terminalSignIns.userId }),
        orm.select({ state: terminalSignIns.state }).from(terminalSignIns).where(isThis)
      ])

      if (approved?.userId) {
        return { state: "approved", userId: approved.userId }
      }

      return left && left.state !== "approved" ? { state: left.state } : null
    },
    async stop(id) {
      await orm
        .update(terminalSignIns)
        .set({ state: "stopped", userId: null })
        .where(and(eq(terminalSignIns.id, id), inArray(terminalSignIns.state, ["waiting", "approved"])))
    },
    async addTerminal(terminal) {
      await orm.insert(terminals).values(terminal)
    },
    async findUser(terminalId) {
      const [found] = await orm
        .select({ userId: terminals.userId })
        .from(terminals)
        .where(and(eq(terminals.id, terminalId), gt(terminals.endsAt, new Date())))

      return found?.userId ?? null
    },
    async removeTerminal(terminalId) {
      await orm.delete(terminals).where(eq(terminals.id, terminalId))
    },
    async removeTerminalsOf(userId) {
      await orm.batch([
        orm.delete(terminals).where(eq(terminals.userId, userId)),
        // One that hasn't fetched its token yet would get it after this.
        orm.delete(terminalSignIns).where(eq(terminalSignIns.userId, userId))
      ])
    }
  }
}
