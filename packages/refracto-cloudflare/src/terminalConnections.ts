import type { HostAccount, HostAccounts } from "@better-apps/refracto/contracts/hostAccounts"
import {
  CONNECTIONS_HEADER,
  terminalCodeSchema,
  terminalConnectionSchema,
  type TerminalConnection,
  type TerminalConnectionState
} from "@better-apps/refracto/review/terminalSignIn"
import { attempted } from "./attempted.ts"
import { refuse } from "./sameSite.ts"
import { sealWith } from "./sealed.ts"
import type { Reviewer, SessionHeader } from "./signIn.ts"
import {
  answerWith,
  readJson,
  refuseFor,
  terminalCodes,
  type TerminalCodes,
  type TerminalCodesOptions
} from "./terminalCodes.ts"

/** Someone at a terminal where they are signed in. */
export interface TerminalPerson {
  reviewer: Reviewer
  /** A fingerprint of the terminal's token. */
  terminalId: string
}

/** What the service sent back, and what it takes to swap that for a connection. */
export interface Exchange {
  code: string
  codeVerifier: string
  returnAddress: string
}

export interface TerminalConnectionsOptions extends TerminalCodesOptions {
  /** The services where people can connect an account, by their address, such as `github.com`. */
  services: ReadonlyMap<string, HostAccounts>
}

/**
 * Connects someone's account to their terminal, with a code that they say yes to in the browser. The service sends the browser
 * back with a code of its own. The server only keeps that one, encrypted and for a few minutes, and swaps it when the terminal
 * comes for the connection. So a connection is never in the database.
 */
export function terminalConnections({ services, ...options }: TerminalConnectionsOptions) {
  const { records, fingerprint, ...codes }: TerminalCodes = terminalCodes(options)
  const connections = sealWith(options.secret, "terminal connections")
  const exchanges = sealWith(options.secret, "terminal exchanges")

  /** Signing out ends the terminal's token, and nobody else has the same one. So the connection ends with it. */
  const ownerOf = ({ reviewer, terminalId }: TerminalPerson) => `${reviewer.id} ${terminalId}`

  async function toHeader(host: string, account: HostAccount, person: TerminalPerson): Promise<SessionHeader> {
    return [CONNECTIONS_HEADER, `${host}=${await connections.seal(JSON.stringify(account), ownerOf(person))}`]
  }

  /** Runs `tryCode` for a code of this person. Everyone else hears that the terminal isn't theirs. */
  async function findOwn(
    request: Request,
    { id }: Reviewer,
    tryCode: (
      found: NonNullable<Awaited<ReturnType<typeof records.findByCode>>>,
      codeId: string
    ) => Promise<Response | null>
  ): Promise<Response> {
    const { data } = terminalCodeSchema.safeParse(await readJson(request))

    if (!data) {
      return refuseFor("wrongCode")
    }

    return codes.limit(fingerprint("code from person", id), data.code, async (codeId) => {
      const found = await records.findByCode(codeId)

      if (!found?.host) {
        return null
      }

      return found.userId === id || found.state === "stopped" ? tryCode(found, codeId) : refuseFor("otherPerson")
    })
  }

  async function swap(id: string, host: string, exchange: string, person: TerminalPerson): Promise<Response> {
    const service = services.get(host)
    const opened = await exchanges.open(exchange, id)

    if (!service || !opened) {
      return refuseFor("expired")
    }

    const { code, ...attempt }: Exchange = JSON.parse(opened)
    const account = await attempted(service.connect(code, attempt))

    if (account instanceof Error || !account) {
      if (account) {
        console.error(`${service.name} didn’t answer as expected.`, account)
      }

      // The terminal still waits, so people can try again in the browser with the same code.
      await records.failToConnect(id, account ? "unavailable" : "interrupted")

      return stillWaiting()
    }

    const saved = await attempted(records.connect(id, account.name))

    if (saved instanceof Error) {
      // Only the page misses it. The terminal has its connection.
      console.error("The page couldn’t learn that a terminal is connected.", saved)
    }

    const answer = answerWith<TerminalConnection>({ host, service: service.name, account: account.name })
    answer.headers.set(...(await toHeader(host, account, person)))

    return answer
  }

  return {
    toHeader,
    /** Returns null for a connection that isn't from this terminal and this person. */
    async open(request: Request, host: string, person: TerminalPerson): Promise<HostAccount | null> {
      const all = request.headers.get(CONNECTIONS_HEADER)?.split(", ") ?? []
      const sealed = all.find((connection) => connection.startsWith(`${host}=`))?.slice(host.length + 1)

      return JSON.parse((sealed && (await connections.open(sealed, ownerOf(person)))) || "null")
    },
    async start(this: void, request: Request, { reviewer }: TerminalPerson): Promise<Response> {
      const { data } = terminalConnectionSchema.safeParse(await readJson(request))

      if (!data) {
        return refuse(400, "Name the computer, its system, and the service.")
      }

      const { host, ...computer } = data

      return services.has(host)
        ? codes.start(request, computer, { host, userId: reviewer.id })
        : refuse(404, `This dashboard can’t connect accounts at ${host}.`)
    },
    /** The terminal asks this again and again, until it is connected. */
    async handOver(this: void, request: Request, person: TerminalPerson): Promise<Response> {
      const id = await codes.readTerminal(request)
      const found = id && (await records.takeExchange(id, person.reviewer.id))

      if (!id || !found) {
        return refuseFor("expired")
      }

      switch (found.state) {
        case "waiting":
          return stillWaiting()
        case "approved":
          return found.exchange === null ? stillWaiting() : swap(id, found.host, found.exchange, person)
        case "declined":
        case "stopped":
          return refuseFor(found.state)
        case "connected":
          return refuseFor("used")
      }
    },
    /** Finds the code that the page sent, and leads to the service if the terminal still waits for this person. */
    leave: (
      request: Request,
      reviewer: Reviewer,
      leadAway: (host: string, codeId: string) => Promise<Response>
    ): Promise<Response> =>
      findOwn(request, reviewer, async ({ state, host }, codeId) =>
        state === "waiting" && host ? leadAway(host, codeId) : null
      ),
    /** Lets the terminal have what the service sent back. If it has stopped waiting, the page finds out by asking. */
    async allow(codeId: string, { id }: Reviewer, exchange: Exchange): Promise<void> {
      await records.allow(codeId, id, (terminal) => exchanges.seal(JSON.stringify(exchange), terminal))
    },
    /** How far the terminal is, for the page that waits for it. */
    describe: (request: Request, reviewer: Reviewer): Promise<Response> =>
      findOwn(request, reviewer, async ({ state, account, problem }) => {
        switch (state) {
          case "waiting":
          case "connected":
            return answerWith<TerminalConnectionState>({ state, account, problem })
          case "approved":
            return answerWith<TerminalConnectionState>({ state: "connecting", account, problem })
          case "declined":
          case "stopped":
            return null
        }
      })
  }
}

const stillWaiting = () => Response.json({}, { status: 202 })
