import { CONNECTIONS_HEADER, type TerminalStart, type TerminalToken } from "@better-apps/refracto/review/terminalSignIn"
import { WorkOS } from "@workos-inc/node"
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { withConnectedAccounts } from "./connectedAccounts.ts"
import { memoryDatabase } from "./fixtures/memoryDatabase.ts"
import { openBrowser as openBrowserAt } from "./fixtures/openBrowser.ts"
import { openForge } from "./fixtures/openForge.ts"
import type { D1Database } from "./organizationRecords.ts"
import { sharedRenewals } from "./sharedRenewals.ts"
import type { SignIn } from "./signIn.ts"
import { withTerminals } from "./terminalSignIn.ts"

const ADDRESS = "https://refracto.example.com"
const HOST = "forge.example"
const CONNECTION = "/auth/terminal/connection"
const MINUTE = 60_000
const HOUR = 60 * MINUTE
const LAPTOP = { computer: "ADA-LAPTOP", system: "windows" }
const WAITING = { state: "waiting", account: null, problem: null }

let database: D1Database
let forge: ReturnType<typeof openForge>
let server: SignIn

type Fields = Readonly<Record<string, string | boolean | null>>

/** Each has its own memory, as each of the computers that the Worker runs on. The browser's cookie says who someone is. */
function openServer(): SignIn {
  const address = ADDRESS
  const secret = "a-long-secret-that-only-this-test-knows"

  const browserSignIn: SignIn = {
    ways: ["email"],
    start: async () => new Response(null, { status: 302 }),
    finish: async () => new Response("another address"),
    async findSession({ headers }) {
      const id = /session=(\w+)/.exec(headers.get("cookie") ?? "")?.[1]

      return id
        ? { reviewer: { id, name: id, email: `${id}@example.com`, accounts: new Map() }, readHeaders: () => [] }
        : null
    }
  }

  const workos = new WorkOS("a-key-that-only-this-test-knows")

  vi.spyOn(workos.userManagement, "getUser").mockImplementation(async (id) => ({
    object: "user",
    id,
    name: id,
    firstName: id,
    lastName: null,
    email: `${id}@example.com`,
    emailVerified: true,
    profilePictureUrl: null,
    lastSignInAt: null,
    locale: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    externalId: null,
    metadata: {}
  }))

  return withConnectedAccounts({
    address,
    secret,
    database,
    renewOnce: sharedRenewals(database),
    services: new Map([[HOST, forge.accounts]]),
    signIn: withTerminals({ address, secret, database, workos, signIn: browserSignIn })
  })
}

function openBrowser(name: string) {
  const browser = openBrowserAt(ADDRESS)
  browser.cookies.set("session", name)

  const post = async (path: string, body: Fields, origin = ADDRESS) =>
    browser.keepCookies(
      await server.finish(
        browser.toRequest(path, {
          method: "POST",
          headers: { "content-type": "application/json", origin },
          body: JSON.stringify(body)
        })
      )
    )

  return {
    ...browser,
    post,
    describe: async (code: string) => (await post(`${CONNECTION}/state`, { code })).json(),
    /** Clicks on the button, and comes back from the service with its answer. */
    async connect(code: string, answer = `code=${crypto.randomUUID()}`) {
      const leaving = await post(`${CONNECTION}/leave`, { code })
      const { address }: { address: string } = await leaving.json()
      const state = new URL(address).searchParams.get("state")
      const path = `/auth/connections/${HOST}/callback?${answer}&state=${state}`

      return browser.keepCookies(await server.finish(browser.toRequest(path)))
    }
  }
}

/** A terminal where someone is signed in. It keeps its connection, as the command does. */
async function openTerminal(name: string) {
  let connection: string | null = null

  const send = async (path: string, body?: Fields, { method = "POST", from = server } = {}) => {
    const headers = new Headers({ "content-type": "application/json" })

    if (token) {
      headers.set("authorization", `Bearer ${token}`)
    }

    if (connection) {
      headers.set(CONNECTIONS_HEADER, connection)
    }

    const init: RequestInit = { method, headers }

    if (body) {
      init.body = JSON.stringify(body)
    }

    const answer = await from.finish(new Request(`${ADDRESS}${path}`, init))
    connection = answer.headers.get(CONNECTIONS_HEADER) ?? connection

    return answer
  }

  let token = ""
  const start: TerminalStart = await (await send("/auth/terminal", LAPTOP)).json()
  await openBrowser(name).post("/auth/terminal/answer", { code: start.code, isApproved: true })
  const signedIn: TerminalToken = await (await send("/auth/terminal/token", { secret: start.secret })).json()
  token = signedIn.token

  return {
    send,
    start: async (): Promise<TerminalStart> => (await send(CONNECTION, { ...LAPTOP, host: HOST })).json(),
    fetch: (secret: string, from = server) => send(`${CONNECTION}/result`, { secret }, { from }),
    readConnection: () => connection,
    keepConnection: (kept: string | null) => (connection = kept),
    /** Reads the session that a request from this terminal has, and the account in it. */
    async findAccount(from = server) {
      const headers = new Headers({ authorization: `Bearer ${token}`, [CONNECTIONS_HEADER]: connection ?? "" })
      const session = await from.findSession(new Request(`${ADDRESS}/api/runs`, { headers }))

      if (!session || session === "unknown") {
        throw new Error("Expected a terminal that is signed in.")
      }

      return { session, account: session.reviewer.accounts.get(HOST) }
    }
  }
}

async function connectTerminal(name: string) {
  const terminal = await openTerminal(name)
  const { code, secret } = await terminal.start()
  await openBrowser(name).connect(code)
  expect((await terminal.fetch(secret)).status).toBe(200)

  return terminal
}

const readRows = async () =>
  JSON.stringify((await database.prepare("select * from terminal_sign_ins, terminals").all()).results)

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] })
  database = await memoryDatabase()
  forge = openForge()
  server = openServer()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe("connecting an account from a terminal", () => {
  it("gives the terminal a connection after someone says yes in the browser", async () => {
    const terminal = await openTerminal("ada")
    const browser = openBrowser("ada")
    const { code, secret, link } = await terminal.start()

    expect(link).toBe(`${ADDRESS}/terminal?connect=${HOST}#${code}`)
    expect(await (await browser.post("/auth/terminal/code", { code })).json()).toMatchObject({
      ...LAPTOP,
      connects: HOST
    })
    expect((await terminal.fetch(secret)).status).toBe(202)

    const back = await browser.connect(code)
    expect(back.headers.get("location")).toBe(`${ADDRESS}/terminal?connection=connecting`)
    expect(await browser.describe(code)).toEqual({ ...WAITING, state: "connecting" })

    const answer = await terminal.fetch(secret)
    expect(await answer.json()).toEqual({ host: HOST, service: "Forge", account: "ada-on-forge" })
    expect(await browser.describe(code)).toEqual({ ...WAITING, state: "connected", account: "ada-on-forge" })
    expect(await (await terminal.findAccount()).account!.findToken()).toBe("token-1")

    const account = await (await terminal.send("/auth/account", undefined, { method: "GET" })).json()
    expect(account).toMatchObject({ connections: [{ host: HOST, account: "ada-on-forge", state: "connected" }] })
  })

  it("proves to the service that the same server asked", async () => {
    await connectTerminal("ada")

    expect(forge.attempts).toEqual([
      { codeVerifier: expect.any(String), returnAddress: `${ADDRESS}/auth/connections/${HOST}/callback` }
    ])
  })

  it("leaves the browser's own connection alone", async () => {
    const terminal = await openTerminal("ada")
    const browser = openBrowser("ada")
    await browser.connect((await terminal.start()).code)

    expect([...browser.cookies.keys()]).toEqual(["session"])
  })

  it("gives the connection out once, also when two ask at the same time", async () => {
    const terminal = await openTerminal("ada")
    const { code, secret } = await terminal.start()
    await openBrowser("ada").connect(code)
    const answers = await Promise.all([terminal.fetch(secret), terminal.fetch(secret, openServer())])

    expect(answers.filter(({ status }) => status === 200)).toHaveLength(1)
    expect(forge.attempts).toHaveLength(1)
    expect((await terminal.fetch(secret)).status).toBe(410)
  })

  it("never makes another token", async () => {
    const terminal = await openTerminal("ada")
    const browser = openBrowser("ada")
    const { code, secret } = await terminal.start()

    expect((await browser.post("/auth/terminal/answer", { code, isApproved: true })).status).toBe(410)
    await browser.connect(code)
    expect((await terminal.send("/auth/terminal/token", { secret })).status).toBe(410)
    expect((await terminal.fetch(secret)).status).toBe(200)
  })

  it("knows only the services of this dashboard", async () => {
    const terminal = await openTerminal("ada")

    expect((await terminal.send(CONNECTION, { ...LAPTOP, host: "anvil.example" })).status).toBe(404)
    expect((await terminal.send(CONNECTION, LAPTOP)).status).toBe(400)
  })
})

describe("a try that didn't work", () => {
  it("can be repeated with the same code when the service said no", async () => {
    const terminal = await openTerminal("ada")
    const browser = openBrowser("ada")
    const { code, secret } = await terminal.start()
    const back = await browser.connect(code, "error=access_denied")

    expect(back.headers.get("location")).toBe(`${ADDRESS}/terminal?connection=declined`)
    expect((await terminal.fetch(secret)).status).toBe(202)
    await browser.connect(code)
    expect((await terminal.fetch(secret)).status).toBe(200)
  })

  it.each([
    ["interrupted", { isOver: true }],
    ["unavailable", { isSilent: true }]
  ])("says %s to the page, and uses nothing twice", async (problem, trouble) => {
    vi.spyOn(console, "error").mockImplementation(() => undefined)
    const terminal = await openTerminal("ada")
    const browser = openBrowser("ada")
    const { code, secret } = await terminal.start()
    await browser.connect(code)
    Object.assign(forge.trouble, trouble)

    expect((await terminal.fetch(secret)).status).toBe(202)
    expect(await browser.describe(code)).toEqual({ ...WAITING, problem })
    expect((await terminal.fetch(secret)).status).toBe(202)
    expect(forge.attempts).toHaveLength(1)

    Object.assign(forge.trouble, { isOver: false, isSilent: false })
    await browser.connect(code)
    expect((await terminal.fetch(secret)).status).toBe(200)
  })

  it("ends when someone cancels, stops the command, or waits too long", async () => {
    const terminal = await openTerminal("ada")
    const browser = openBrowser("ada")
    const [canceled, stopped, late] = [await terminal.start(), await terminal.start(), await terminal.start()]

    await browser.post("/auth/terminal/answer", { code: canceled.code, isApproved: false })
    expect(await (await terminal.fetch(canceled.secret)).json()).toMatchObject({ reason: "declined" })

    await browser.connect(stopped.code)
    await terminal.send("/auth/terminal/stop", { secret: stopped.secret })
    expect(await browser.describe(stopped.code)).toMatchObject({ reason: "stopped" })
    expect((await terminal.fetch(stopped.secret)).status).toBe(410)

    await browser.connect(late.code)
    vi.advanceTimersByTime(5 * MINUTE)
    expect(await (await terminal.fetch(late.secret)).json()).toMatchObject({ reason: "expired" })
    expect(forge.attempts).toEqual([])
  })
})

describe("someone else", () => {
  it("can't connect their account to this terminal, or see whose it is", async () => {
    const terminal = await openTerminal("ada")
    const eve = openBrowser("eve")
    const { code, secret } = await terminal.start()

    for (const step of ["leave", "state"]) {
      const answer = await eve.post(`${CONNECTION}/${step}`, { code })
      expect(answer.status).toBe(403)
      expect(await answer.json()).toEqual({
        message: "Your terminal is signed in as someone else.",
        code: "otherPerson",
        reason: "otherPerson"
      })
    }

    expect((await terminal.fetch(secret)).status).toBe(202)
  })

  it("can't finish what someone began in the same browser", async () => {
    const terminal = await openTerminal("ada")
    const browser = openBrowser("ada")
    const { code, secret } = await terminal.start()
    const { address } = await (await browser.post(`${CONNECTION}/leave`, { code })).json()
    browser.cookies.set("session", "eve")
    const state = new URL(address).searchParams.get("state")
    await server.finish(browser.toRequest(`/auth/connections/${HOST}/callback?code=one&state=${state}`))

    expect((await terminal.fetch(secret)).status).toBe(202)
    expect(forge.attempts).toEqual([])
  })

  it("can't fetch the connection with the secret alone", async () => {
    const [ada, eve] = [await openTerminal("ada"), await openTerminal("eve")]
    const { code, secret } = await ada.start()
    await openBrowser("ada").connect(code)

    expect((await eve.fetch(secret)).status).toBe(410)
    expect((await openBrowser("ada").post(`${CONNECTION}/result`, { secret })).status).toBe(403)
    expect((await ada.fetch(secret)).status).toBe(200)
  })

  it("can't use a connection that they copied", async () => {
    const [ada, eve] = [await connectTerminal("ada"), await openTerminal("eve")]
    eve.keepConnection(ada.readConnection())

    expect((await eve.findAccount()).account).toBeUndefined()
  })

  it("can't start anything from another website", async () => {
    const terminal = await openTerminal("ada")
    const browser = openBrowser("ada")
    const { code } = await terminal.start()

    for (const step of ["leave", "state"]) {
      expect((await browser.post(`${CONNECTION}/${step}`, { code }, "https://evil.example")).status).toBe(403)
    }
  })

  it("has to wait after five wrong codes", async () => {
    const terminal = await openTerminal("ada")
    const browser = openBrowser("ada")
    const { code } = await terminal.start()

    for (const wrong of ["BBBBBBBB", "CCCCCCCC", "DDDDDDDD", "FFFFFFFF", "GGGGGGGG"]) {
      expect((await browser.post(`${CONNECTION}/leave`, { code: wrong })).status).toBe(404)
    }

    expect((await browser.post(`${CONNECTION}/leave`, { code })).status).toBe(429)
  })
})

describe("a connection whose token has ended", () => {
  it("is renewed once, and goes back to each command that asked at the same time", async () => {
    const terminal = await connectTerminal("ada")
    const old = terminal.readConnection()
    vi.advanceTimersByTime(9 * HOUR)
    const requests = await Promise.all([terminal.findAccount(), terminal.findAccount(openServer())])

    for (const { session, account } of requests) {
      expect(await account!.findToken()).toBe("token-2")
      const [[name, connection] = []] = session.readHeaders()
      expect(name).toBe(CONNECTIONS_HEADER)
      expect(connection).not.toBe(old)

      // Whichever one the command saves last, it works.
      terminal.keepConnection(connection!)
      expect(await (await terminal.findAccount(openServer())).account!.findToken()).toBe("token-2")
    }

    expect(forge.renewals()).toBe(1)
  })

  it("comes back with the answer of any address", async () => {
    const terminal = await connectTerminal("ada")
    vi.advanceTimersByTime(9 * HOUR)
    const answer = await terminal.send("/auth/account", undefined, { method: "GET" })

    expect(answer.headers.get(CONNECTIONS_HEADER)).toMatch(/^forge\.example=[\w-]+$/)
    expect(answer.headers.get("cache-control")).toBe("no-store")
    expect(answer.headers.getSetCookie()).toEqual([])
  })
})

describe("taking a connection back", () => {
  it("ends it when someone signs out, here or everywhere", async () => {
    for (const path of ["/auth/terminal", "/auth/terminals"]) {
      const terminal = await connectTerminal("ada")
      const next = await openTerminal("ada")
      next.keepConnection(terminal.readConnection())
      await terminal.send(path, undefined, { method: "DELETE" })

      await expect(terminal.findAccount()).rejects.toThrow("Expected a terminal that is signed in.")

      // A new sign-in of the same person doesn't bring it back.
      const later = await openTerminal("ada")
      later.keepConnection(terminal.readConnection())
      expect((await later.findAccount()).account).toBeUndefined()
    }
  })

  it("ends one that still waits when someone signs out everywhere", async () => {
    const terminal = await openTerminal("ada")
    const { code } = await terminal.start()
    await openBrowser("ada").connect(code)
    await terminal.send("/auth/terminals", undefined, { method: "DELETE" })

    expect(await readRows()).toBe("[]")
    expect((await database.prepare("select * from terminal_sign_ins").all()).results).toEqual([])
  })

  it("takes the permission back at the service", async () => {
    const terminal = await connectTerminal("ada")
    const answer = await terminal.send(`/auth/connections/${HOST}`, undefined, { method: "DELETE" })

    expect(answer.status).toBe(204)
    expect(answer.headers.getSetCookie()).toEqual([])
    expect(forge.disconnected).toEqual(["token-1"])
  })
})

it("keeps no connection in the database, and what the service sent back only encrypted", async () => {
  const terminal = await openTerminal("ada")
  const { code, secret } = await terminal.start()
  await openBrowser("ada").connect(code, "code=code-of-the-service")
  const waiting = await readRows()
  await terminal.fetch(secret)
  const connected = await readRows()

  expect(waiting).toContain(`"host":"${HOST}"`)

  for (const text of ["code-of-the-service", forge.attempts[0]!.codeVerifier, secret, code, code.replace("-", "")]) {
    expect(waiting).not.toContain(text)
  }

  expect(connected).toContain('"exchange":null')
  expect(connected).not.toContain("token-1")
  expect(connected).not.toContain(terminal.readConnection()!.split("=")[1])
})
