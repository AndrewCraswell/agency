import type { TerminalComputer } from "@better-apps/refracto/review/terminalSignIn"
import { and, eq, gt, inArray, isNotNull, isNull, lte, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { terminals, terminalSignIns } from "./database/schema.ts"
import type { D1Database } from "./organizationRecords.ts"

type SignInRow = typeof terminalSignIns.$inferSelect

export type SignInState = SignInRow["state"]

interface NewSignIn extends TerminalComputer {
  id: string
  code: string
  endsAt: Date
  /** Only for connecting an account: where, and whose terminal it is. */
  host?: string
  userId?: string
}

type FoundSignIn = Omit<SignInRow, "code" | "exchange" | "id">

interface FoundExchange {
  state: SignInState
  host: string
  /** Null when there is none, or when someone else took it. */
  exchange: string | null
}

/**
 * Keeps the terminals where someone is signed in, and the ones that wait for it. Everything secret comes in here as a
 * fingerprint. What has ended is never found, even when nobody has deleted it yet.
 */
export interface TerminalRecords {
  start(signIn: NewSignIn): Promise<void>
  findByCode(code: string): Promise<FoundSignIn | null>
  /** Works once for each code. Returns whether this was the first answer. Nobody can say yes to a connection with this. */
  answer(code: string, userId: string, isApproved: boolean): Promise<boolean>
  /**
   * Makes this the terminal of whoever said yes. That works once, and all in one step, so `removeTerminalsOf` finds either the
   * approval or the terminal. Returns "approved" only when there is a terminal now, and null when nothing waits any more.
   */
  handOver(id: string, terminal: Omit<typeof terminals.$inferSelect, "userId">): Promise<SignInState | null>
  stop(id: string): Promise<void>
  /** Keeps what the service sent back, which `seal` encrypts for the terminal. Only the terminal's own person can do this. */
  allow(code: string, userId: string, seal: (id: string) => Promise<string>): Promise<void>
  /** Gives out what `allow` kept, once. Returns null when nothing waits any more, or when the terminal isn't this person's. */
  takeExchange(id: string, userId: string): Promise<FoundExchange | null>
  /** Tells the page that the terminal has its connection. */
  connect(id: string, account: string): Promise<void>
  /** Lets people try again. */
  failToConnect(id: string, problem: NonNullable<SignInRow["problem"]>): Promise<void>
  findUser(terminalId: string): Promise<string | null>
  removeTerminal(terminalId: string): Promise<void>
  removeTerminalsOf(userId: string): Promise<void>
}

export function terminalRecords(database: D1Database): TerminalRecords {
  const orm = drizzle(database, { casing: "snake_case" })
  const isOpen = () => gt(terminalSignIns.endsAt, new Date())
  /** Someone could have stopped the command meanwhile. */
  const isSwapping = (id: string) => and(eq(terminalSignIns.id, id), eq(terminalSignIns.state, "approved"))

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
      const { computer, system, state, userId, endsAt, host, account, problem } = terminalSignIns

      const [found] = await orm
        .select({ computer, system, state, userId, endsAt, host, account, problem })
        .from(terminalSignIns)
        .where(and(eq(terminalSignIns.code, code), isOpen()))

      return found ?? null
    },
    async answer(code, userId, isApproved) {
      const answered = await orm
        .update(terminalSignIns)
        .set(isApproved ? { state: "approved", userId } : { state: "declined" })
        .where(
          and(
            eq(terminalSignIns.code, code),
            eq(terminalSignIns.state, "waiting"),
            isApproved ? isNull(terminalSignIns.host) : undefined,
            isOpen()
          )
        )
        .returning({ id: terminalSignIns.id })

      return answered.length > 0
    },
    async handOver(id, terminal) {
      // Saying yes to a connection never makes another token.
      const isThis = and(eq(terminalSignIns.id, id), isNull(terminalSignIns.host), isOpen())
      const isApproved = and(isThis, eq(terminalSignIns.state, "approved"))

      const [added, , [left]] = await orm.batch([
        orm
          .insert(terminals)
          .select(
            orm
              .select({
                id: sql<string>`${terminal.id}`.as("id"),
                userId: terminalSignIns.userId,
                endsAt: sql<Date>`${terminal.endsAt.getTime()}`.as("ends_at")
              })
              .from(terminalSignIns)
              .where(isApproved)
          )
          .returning({ id: terminals.id }),
        orm.delete(terminalSignIns).where(isApproved),
        orm.select({ state: terminalSignIns.state }).from(terminalSignIns).where(isThis)
      ])

      return added.length > 0 ? "approved" : (left?.state ?? null)
    },
    async stop(id) {
      await orm
        .update(terminalSignIns)
        .set({ state: "stopped", userId: null, exchange: null })
        .where(and(eq(terminalSignIns.id, id), inArray(terminalSignIns.state, ["waiting", "approved"])))
    },
    async allow(code, userId, seal) {
      const isWaiting = and(
        eq(terminalSignIns.code, code),
        eq(terminalSignIns.userId, userId),
        eq(terminalSignIns.state, "waiting"),
        isNotNull(terminalSignIns.host),
        isOpen()
      )

      const [found] = await orm.select({ id: terminalSignIns.id }).from(terminalSignIns).where(isWaiting)

      if (found) {
        await orm
          .update(terminalSignIns)
          .set({ state: "approved", exchange: await seal(found.id), problem: null })
          .where(isWaiting)
      }
    },
    async takeExchange(id, userId) {
      const { state, host, exchange } = terminalSignIns
      const isThis = and(eq(terminalSignIns.id, id), eq(terminalSignIns.userId, userId), isOpen())
      const [found] = await orm.select({ state, host, exchange }).from(terminalSignIns).where(isThis)

      if (!found?.host) {
        return null
      }

      const isTaken =
        found.exchange !== null &&
        (
          await orm
            .update(terminalSignIns)
            .set({ exchange: null })
            .where(and(isThis, eq(exchange, found.exchange)))
            .returning({ id: terminalSignIns.id })
        ).length > 0

      return { state: found.state, host: found.host, exchange: isTaken ? found.exchange : null }
    },
    async connect(id, account) {
      await orm.update(terminalSignIns).set({ state: "connected", account }).where(isSwapping(id))
    },
    async failToConnect(id, problem) {
      await orm.update(terminalSignIns).set({ state: "waiting", problem }).where(isSwapping(id))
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
