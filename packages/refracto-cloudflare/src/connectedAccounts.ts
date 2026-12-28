import type { HostAccount, HostAccounts } from "@better-apps/refracto/contracts/hostAccounts"
import { TERMINAL_PAGE } from "@better-apps/refracto/review/terminalSignIn"
import { attempted } from "./attempted.ts"
import { readCookie, writeCookie } from "./cookies.ts"
import { createMemory } from "./memory.ts"
import type { D1Database } from "./organizationRecords.ts"
import { notAnswering } from "./projectAccess.ts"
import { isSameSite, refuse } from "./sameSite.ts"
import { sealWith } from "./sealed.ts"
import type { RenewOnce } from "./sharedRenewals.ts"
import {
  NOT_WORKING,
  SIGN_IN_PAGE,
  SIGNED_OUT,
  type ConnectedAccount,
  type Reviewer,
  type Session,
  type SessionHeader,
  type SignIn
} from "./signIn.ts"
import { findPage } from "./signInProblem.ts"
import { createSecret } from "./terminalCodes.ts"
import { terminalConnections, type TerminalPerson } from "./terminalConnections.ts"

const ATTEMPT = "__Host-refracto-connecting"
const ATTEMPT_SECONDS = 10 * 60

/** Remembers in this browser who has seen the offer to connect an account. */
const OFFERED = "__Host-refracto-offered"

/** GitHub ends a connection that nobody has used for six months. */
const CONNECTION_SECONDS = 180 * 24 * 60 * 60

/** A token that ends this soon could end on its way. */
const MARGIN_MS = 60_000

/** Many requests can leave with the same old cookie, and its key to the next token works only once. */
const RENEWAL_LIFE_MS = 10 * 60_000

const ACCOUNT = "/auth/account"

/** The service's address, then whether someone comes back from it, or only gets the offer to connect. */
const CONNECTION = /^\/auth\/connections\/([a-z\d.-]+)(?:\/(callback|offer))?$/

/** Where a terminal starts to connect an account, and then asks for it. */
const TERMINAL_CONNECTION = "/auth/terminal/connection"

/** What has to survive the way to the service and back. */
interface Attempt {
  host: string
  page: string
  /** A fingerprint of the code that a terminal shows, when the connection is for that terminal. */
  terminalCode?: string
  state: string
  codeVerifier: string
}

/** What the page learns when someone comes back. */
type Outcome = "connected" | "connecting" | "declined" | "interrupted" | "unavailable"

export interface ConnectedAccountsOptions {
  signIn: SignIn
  /** The dashboard's own address, such as `https://refracto.example.com`. */
  address: string
  /** The services where people can connect an account, by their address, such as `github.com`. */
  services: ReadonlyMap<string, HostAccounts>
  renewOnce: RenewOnce
  database: D1Database
  /** Any random text with at least 32 characters. It encrypts the cookies. */
  secret: string
}

/** Where someone goes right after signing in, before they get to `page`. It only stops there if an account is missing. */
export function offerConnection(address: string, host: string, page: string): string {
  return `${address}/auth/connections/${host}/offer?${new URLSearchParams({ page }).toString()}`
}

/**
 * Adds people's accounts at other services to their sign-in. An account stays in this browser, in an encrypted cookie that
 * only works together with the session of the same person. A terminal keeps its own, which only works from that terminal.
 */
export function withConnectedAccounts(options: ConnectedAccountsOptions): SignIn {
  const { signIn, address, services, renewOnce, secret } = options
  const terminals = terminalConnections(options)
  const box = sealWith(secret, "connected accounts")
  const renewals = createMemory<Promise<HostAccount | null>>({ lifeMs: RENEWAL_LIFE_MS })

  const cookieOf = (host: string) => `__Host-refracto-at-${host}`
  const forget = (name: string) => writeCookie(name, "", { seconds: 0 })

  const keep = async (host: string, account: HostAccount, { id }: Reviewer) =>
    writeCookie(cookieOf(host), await box.seal(JSON.stringify(account), id), { seconds: CONNECTION_SECONDS })

  const toHeader = async (host: string, account: HostAccount, { reviewer, terminalId }: Session) =>
    terminalId === undefined
      ? (["set-cookie", await keep(host, account, reviewer)] as const)
      : terminals.toHeader(host, account, { reviewer, terminalId })

  async function readAccount(request: Request, host: string, { reviewer, terminalId }: Session) {
    if (terminalId !== undefined) {
      return terminals.open(request, host, { reviewer, terminalId })
    }

    const account: HostAccount | null = JSON.parse(
      (await box.open(readCookie(request, cookieOf(host)), reviewer.id)) ?? "null"
    )

    return account
  }

  async function readAttempt(request: Request, { id }: Reviewer): Promise<Attempt | null> {
    return JSON.parse((await box.open(readCookie(request, ATTEMPT), id)) ?? "null")
  }

  function renew(service: HostAccounts, account: HostAccount, key: string): Promise<HostAccount | null> {
    const next =
      renewals.read(key) ??
      renewals.keep(
        key,
        renewOnce(key, () => service.renew(account))
      )

    // The key still works when the service wasn't answering.
    next.catch(() => renewals.forget(key))

    return next
  }

  /** Renews the token when someone needs it, and not before. Most pages don't. */
  function connect(
    host: string,
    service: HostAccounts,
    account: HostAccount,
    session: Session,
    renewed: SessionHeader[]
  ): ConnectedAccount {
    let current = account

    return {
      name: account.name,
      async findToken() {
        if (current.expiresAt === null || Date.now() < current.expiresAt - MARGIN_MS) {
          return current.token
        }

        const next = current.renewalKey === null ? null : await renew(service, current, current.renewalKey)

        if (!next) {
          return null
        }

        current = next
        renewed.push(await toHeader(host, next, session))

        return next.token
      }
    }
  }

  async function findSession(request: Request): Promise<Session | "unknown" | null> {
    const session = await signIn.findSession(request)

    if (!session || session === "unknown") {
      return session
    }

    const { reviewer } = session
    const renewed: SessionHeader[] = []
    const accounts = new Map(reviewer.accounts)

    for (const [host, service] of services) {
      const account = await readAccount(request, host, session)

      if (account) {
        accounts.set(host, connect(host, service, account, session, renewed))
      }
    }

    return {
      ...session,
      reviewer: { ...reviewer, accounts },
      readHeaders: () => [...session.readHeaders(), ...renewed]
    }
  }

  async function leave(host: string, service: HostAccounts, request: Request, reviewer: Reviewer): Promise<Response> {
    const { searchParams } = new URL(request.url)
    const page = findPage(searchParams.get("page") ?? "/", address)
    const choosesAccount = searchParams.has("choose")
    const attempt = { host, page, state: createSecret(), codeVerifier: createSecret() }
    const sealed = await box.seal(JSON.stringify(attempt), reviewer.id)

    const startPage = await service.findStartPage({ ...attempt, choosesAccount, returnAddress: toReturnAddress(host) })

    return redirect(startPage, [writeCookie(ATTEMPT, sealed, { seconds: ATTEMPT_SECONDS })])
  }

  /** Our own page asks for this after someone has clicked, so no link can connect an account to a terminal. */
  const leaveForTerminal = (request: Request, reviewer: Reviewer): Promise<Response> =>
    terminals.leave(request, reviewer, async (host, terminalCode) => {
      const service = services.get(host)

      if (!service) {
        return refuse(404, `This dashboard can’t connect accounts at ${host}.`)
      }

      const page = `${address}${TERMINAL_PAGE}`
      const attempt = { host, page, terminalCode, state: createSecret(), codeVerifier: createSecret() }

      const startPage = await attempted(
        // Whoever approves from this terminal does it with the account that they choose now.
        service.findStartPage({ ...attempt, choosesAccount: true, returnAddress: toReturnAddress(host) })
      )

      if (startPage instanceof Error) {
        report(service, startPage)

        return refuse(503, notAnswering(service.name))
      }

      const sealed = await box.seal(JSON.stringify(attempt), reviewer.id)

      return withCookies(Response.json({ address: startPage }), [
        writeCookie(ATTEMPT, sealed, { seconds: ATTEMPT_SECONDS })
      ])
    })

  /** Asks once in each browser, and again when connecting didn't work. Everyone else gets to their page. */
  function offer(host: string, request: Request, { id, accounts }: Reviewer): Response {
    const { searchParams } = new URL(request.url)
    const page = findPage(searchParams.get("page"), address)
    const outcome = searchParams.get("connection")
    const isConnected = accounts.has(host)
    const isAsked = readCookie(request, OFFERED) === id && outcome === null
    // Someone who signs in to their terminal isn't here to review.
    const isInTheWay = new URL(page).pathname === TERMINAL_PAGE

    if (isConnected || isAsked || isInTheWay) {
      return redirect(page, [])
    }

    const step = new URL(SIGN_IN_PAGE, address)
    step.search = new URLSearchParams({ connect: host, page, ...(outcome && { connection: outcome }) }).toString()

    return redirect(step.href, [writeCookie(OFFERED, id, { seconds: CONNECTION_SECONDS })])
  }

  async function comeBack(host: string, service: HostAccounts, request: Request, reviewer: Reviewer) {
    const { searchParams } = new URL(request.url)
    const attempt = await readAttempt(request, reviewer)

    if (!attempt || attempt.host !== host || searchParams.get("state") !== attempt.state) {
      return leadTo(attempt?.page ?? address, "interrupted")
    }

    const code = searchParams.get("code")

    return code
      ? finish(service, code, attempt, reviewer)
      : leadTo(attempt.page, searchParams.get("error") === "access_denied" ? "declined" : "interrupted")
  }

  async function finish(service: HostAccounts, code: string, attempt: Attempt, reviewer: Reviewer): Promise<Response> {
    const { host, page, codeVerifier, terminalCode } = attempt

    if (terminalCode !== undefined) {
      await terminals.allow(terminalCode, reviewer, { code, codeVerifier, returnAddress: toReturnAddress(host) })

      return leadTo(page, "connecting")
    }

    const account = await attempted(service.connect(code, { codeVerifier, returnAddress: toReturnAddress(host) }))

    if (account instanceof Error) {
      report(service, account)

      return leadTo(page, "unavailable")
    }

    return account ? leadTo(page, "connected", [await keep(host, account, reviewer)]) : leadTo(page, "interrupted")
  }

  const toReturnAddress = (host: string) => `${address}/auth/connections/${host}/callback`

  function leadTo(page: string, connection: Outcome, cookies: readonly string[] = []): Response {
    const url = new URL(page)
    url.searchParams.set("connection", connection)

    return redirect(url.href, [...cookies, forget(ATTEMPT)])
  }

  async function disconnect(host: string, service: HostAccounts, request: Request, session: Session) {
    const { reviewer, terminalId } = session

    if (terminalId === undefined && !isSameSite(request)) {
      return refuse(403, "This request came from another website.")
    }

    const account = reviewer.accounts.get(host)

    const answer = await attempted(
      (async () => {
        const token = await account?.findToken()

        if (token) {
          await service.disconnect(token)
        }
      })()
    )

    if (answer instanceof Error) {
      report(service, answer)

      return refuse(503, notAnswering(service.name))
    }

    // A terminal forgets its own connection.
    return withCookies(new Response(null, { status: 204 }), terminalId === undefined ? [forget(cookieOf(host))] : [])
  }

  async function describe({ id, name, email, accounts }: Reviewer): Promise<Response> {
    const connections = await Promise.all(
      Array.from(accounts, async ([host, account]) => {
        // When the service isn't answering, the connection is as good as before.
        const isExpired = (await attempted(account.findToken())) === null

        return { host, account: account.name, state: isExpired ? "expired" : "connected" }
      })
    )

    return Response.json({ id, name, email, connections })
  }

  /** Our own page sends these. */
  const forPage =
    (request: Request, answer: (request: Request, reviewer: Reviewer) => Promise<Response>) =>
    async ({ reviewer }: Session) =>
      isSameSite(request) ? answer(request, reviewer) : refuse(403, "This request came from another website.")

  const forTerminal =
    (request: Request, answer: (request: Request, person: TerminalPerson) => Promise<Response>) =>
    async ({ reviewer, terminalId }: Session) =>
      terminalId === undefined ? refuse(403, "Only a terminal can do this.") : answer(request, { reviewer, terminalId })

  /** Returns null for an address that isn't about accounts. */
  function findAnswer(request: Request): ((session: Session) => Promise<Response>) | null {
    const { pathname } = new URL(request.url)

    switch (`${request.method} ${pathname}`) {
      case `GET ${ACCOUNT}`:
        return ({ reviewer }) => describe(reviewer)
      case `POST ${TERMINAL_CONNECTION}`:
        return forTerminal(request, terminals.start)
      case `POST ${TERMINAL_CONNECTION}/result`:
        return forTerminal(request, terminals.handOver)
      case `POST ${TERMINAL_CONNECTION}/leave`:
        return forPage(request, leaveForTerminal)
      case `POST ${TERMINAL_CONNECTION}/state`:
        return forPage(request, terminals.describe)
    }

    const [, host = "", step] = CONNECTION.exec(pathname) ?? []
    const service = services.get(host)

    if (service && request.method === "GET") {
      return async ({ reviewer }) => {
        if (step === "offer") {
          return offer(host, request, reviewer)
        }

        return (step === "callback" ? comeBack : leave)(host, service, request, reviewer)
      }
    }

    return service && !step && request.method === "DELETE"
      ? (session) => disconnect(host, service, request, session)
      : null
  }

  return {
    ways: signIn.ways,
    start: (request) => signIn.start(request),
    async finish(request) {
      const answer = findAnswer(request)

      if (!answer) {
        return signIn.finish(request)
      }

      const session = await findSession(request)

      if (session === "unknown") {
        return refuse(503, NOT_WORKING)
      }

      if (!session) {
        return CONNECTION.test(new URL(request.url).pathname) && request.method === "GET"
          ? signIn.start(request)
          : refuse(401, SIGNED_OUT)
      }

      const response = await attempted(answer(session))

      if (response instanceof Error) {
        console.error("Connecting an account failed.", response)

        return refuse(503, NOT_WORKING)
      }

      // The answer's own cookies come last, because the last one of a name counts.
      const cookies = response.headers.getSetCookie()
      const complete = withCookies(response, [])
      session.readHeaders().forEach(([name, value]) => complete.headers.append(name, value))
      cookies.forEach((cookie) => complete.headers.append("set-cookie", cookie))

      return complete
    },
    findSession
  }
}

const report = ({ name }: HostAccounts, error: Error) => console.error(`${name} didn’t answer as expected.`, error)

function redirect(location: string, cookies: readonly string[]): Response {
  return withCookies(new Response(null, { status: 302, headers: { location } }), cookies)
}

function withCookies(response: Response, cookies: readonly string[]): Response {
  response.headers.delete("set-cookie")
  response.headers.set("cache-control", "no-store")
  cookies.forEach((cookie) => response.headers.append("set-cookie", cookie))

  return response
}
