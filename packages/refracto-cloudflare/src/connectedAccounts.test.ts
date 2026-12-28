import type { HostAccount, HostAccounts } from "@better-apps/refracto/contracts/hostAccounts"
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { withConnectedAccounts } from "./connectedAccounts.ts"
import { memoryDatabase } from "./fixtures/memoryDatabase.ts"
import { openBrowser as openBrowserAt } from "./fixtures/openBrowser.ts"
import { sharedRenewals } from "./sharedRenewals.ts"
import type { Session, SignIn } from "./signIn.ts"

const ADDRESS = "https://refracto.example.com"
const CONNECT = "/auth/connections/forge.example"
const HOUR = 60 * 60_000
const ADA = { id: "user_ada", name: "Ada", email: "ada@example.com" }

let forge: ReturnType<typeof openForge>
let signIn: SignIn
let database: Awaited<ReturnType<typeof memoryDatabase>>

/** Who is signed in, or why nobody is. */
let person: typeof ADA | "unknown" | null
let sessionCookies: string[]

/** Stands in for a service with accounts. Each code and each renewal key works once. */
function openForge() {
  let round = 0
  const used = new Set<string>()
  const disconnected: string[] = []
  const trouble = { isSilent: false, isOver: false }

  function next(name: string): HostAccount {
    round += 1

    return { name, token: `token-${round}`, expiresAt: Date.now() + 8 * HOUR, renewalKey: `next-${round}` }
  }

  async function takeOnce(key: string, name: string): Promise<HostAccount | null> {
    if (trouble.isSilent) {
      throw new Error("Forge is down")
    }

    if (used.has(key) || trouble.isOver) {
      return null
    }

    used.add(key)

    return next(name)
  }

  const accounts: HostAccounts = {
    name: "Forge",
    findStartPage: async ({ returnAddress, state, choosesAccount }) =>
      `https://forge.example/${choosesAccount ? "choose" : "agree"}?back=${returnAddress}&state=${state}`,
    connect: (code) => takeOnce(code, "ada-on-forge"),
    renew: ({ name, renewalKey }) => takeOnce(renewalKey!, name),
    async disconnect(token) {
      if (trouble.isSilent) {
        throw new Error("Forge is down")
      }

      disconnected.push(token)
    }
  }

  return { accounts, disconnected, trouble, renewals: () => round - 1 }
}

/** Each has its own memory, as each of the computers that the Worker runs on. */
const openAccounts = (secret = "a-long-secret-that-only-this-test-knows") =>
  withConnectedAccounts({
    address: ADDRESS,
    secret,
    renewOnce: sharedRenewals(database),
    services: new Map([
      ["forge.example", forge.accounts],
      ["anvil.example", forge.accounts]
    ]),
    signIn: {
      ways: ["github", "email"],
      start: async ({ url }) => new Response(null, { status: 302, headers: { location: `/sign-in?page=${url}` } }),
      finish: async () => new Response("another address"),
      async findSession() {
        return person && person !== "unknown"
          ? { reviewer: { ...person, accounts: new Map() }, readCookies: () => sessionCookies }
          : person
      }
    }
  })

const openBrowser = () => openBrowserAt(ADDRESS)

type Browser = ReturnType<typeof openBrowser>

const toDelete = (browser: Browser, origin = ADDRESS) =>
  browser.toRequest(CONNECT, { method: "DELETE", headers: { origin, "content-type": "application/json" } })

/** Goes to the service and comes back with its answer. */
async function connect(browser: Browser, { page = "/runs/7?view=split", answer = "code=one" } = {}) {
  const start = browser.keepCookies(
    await signIn.finish(browser.toRequest(`${CONNECT}?page=${encodeURIComponent(page)}`))
  )

  const state = new URL(start.headers.get("location")!).searchParams.get("state")

  return browser.keepCookies(await signIn.finish(browser.toRequest(`${CONNECT}/callback?${answer}&state=${state}`)))
}

async function readSession(browser: Browser, from = signIn): Promise<Session> {
  const session = await from.findSession(browser.toRequest("/runs"))

  if (!session || session === "unknown") {
    throw new Error("Expected someone who is signed in.")
  }

  return session
}

const findAccount = async (browser: Browser, from = signIn) =>
  (await readSession(browser, from)).reviewer.accounts.get("forge.example")

const readAccount = async (browser: Browser) => (await signIn.finish(browser.toRequest("/auth/account"))).json()

const readLocation = (response: Response) => response.headers.get("location")

beforeEach(async () => {
  database = await memoryDatabase()
  forge = openForge()
  person = ADA
  sessionCookies = []
  signIn = openAccounts()
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

it("connects an account, and leads back to the same page", async () => {
  const browser = openBrowser()

  expect(await readAccount(browser)).toEqual({ ...ADA, connections: [] })

  const back = await connect(browser)

  expect(readLocation(back)).toBe(`${ADDRESS}/runs/7?view=split&connection=connected`)
  expect(back.headers.get("cache-control")).toBe("no-store")
  expect(await (await findAccount(browser))?.findToken()).toBe("token-1")
  expect(await readAccount(browser)).toEqual({
    ...ADA,
    connections: [{ host: "forge.example", account: "ada-on-forge", state: "connected" }]
  })
})

it("asks which account to use only when someone wants another one", async () => {
  const browser = openBrowser()
  const leave = async (query: string) => readLocation(await signIn.finish(browser.toRequest(`${CONNECT}?${query}`)))

  expect(await leave("page=/settings")).toContain("https://forge.example/agree?")
  expect(await leave("page=/settings&choose=account")).toContain("https://forge.example/choose?")
})

it("keeps the account where only the server can read it", async () => {
  const browser = openBrowser()
  const back = await connect(browser)
  const cookies = back.headers.getSetCookie()

  expect(cookies.every((cookie) => /HttpOnly; Secure; SameSite=Lax/.test(cookie))).toBe(true)
  expect(cookies.join()).not.toMatch(/token-1|next-1|ada-on-forge/)
  // With another secret, or for someone else in the same browser, the cookie says nothing.
  expect(await findAccount(browser, openAccounts("another-secret-with-enough-characters"))).toBeUndefined()

  person = { ...ADA, id: "user_eve" }
  expect(await findAccount(browser)).toBeUndefined()

  person = ADA
  expect(await findAccount(browser)).toBeDefined()
})

it("takes no cookie that someone has changed", async () => {
  const browser = openBrowser()
  await connect(browser)
  const [name, value] = [...browser.cookies].find(([key]) => key.includes("forge.example"))!
  browser.cookies.set(name, `${value.slice(0, -1)}${value.endsWith("A") ? "B" : "A"}`.replace(/^./, "x"))

  expect(await findAccount(browser)).toBeUndefined()

  browser.cookies.set(name, "x")
  expect(await findAccount(browser)).toBeUndefined()
})

describe("the offer to connect an account", () => {
  const PAGE = "/runs/7?view=split"
  const offer = (page = PAGE) => `${CONNECT}/offer?${new URLSearchParams({ page }).toString()}`

  const ask = async (browser: Browser, path = offer()) =>
    readLocation(browser.keepCookies(await signIn.finish(browser.toRequest(path))))

  const STEP = `${ADDRESS}/sign-in?${new URLSearchParams({ connect: "forge.example", page: `${ADDRESS}${PAGE}` }).toString()}`

  it("comes once for each person", async () => {
    const browser = openBrowser()

    expect(await ask(browser)).toBe(STEP)
    expect(await ask(browser)).toBe(`${ADDRESS}${PAGE}`)

    person = { ...ADA, id: "user_eve" }
    expect(await ask(browser)).toBe(STEP)
  })

  it("isn't for someone who has connected one", async () => {
    const browser = openBrowser()
    const back = await connect(browser, { page: offer() })

    expect(await ask(browser, readLocation(back)!)).toBe(`${ADDRESS}${PAGE}`)
  })

  it("comes again when the service said no", async () => {
    const browser = openBrowser()
    await ask(browser)
    const back = await connect(browser, { page: offer(), answer: "error=access_denied" })

    expect(await ask(browser, readLocation(back)!)).toBe(`${STEP}&connection=declined`)
  })

  it("doesn't stop someone who signs in to their terminal", async () => {
    const browser = openBrowser()

    expect(await ask(browser, offer("/terminal"))).toBe(`${ADDRESS}/terminal`)
    expect(await ask(browser)).toBe(STEP)
  })

  it("only leads to the dashboard's own pages", async () => {
    const browser = openBrowser()
    await ask(browser)

    expect(await ask(browser, offer("https://evil.example/runs"))).toBe(ADDRESS)
  })
})

describe("a way back that isn't right", () => {
  it.each([
    ["error=access_denied", "declined"],
    ["error=server_error", "interrupted"],
    ["code=", "interrupted"]
  ])("ends with %s as %s", async (answer, connection) => {
    const back = await connect(openBrowser(), { answer })

    expect(readLocation(back)).toBe(`${ADDRESS}/runs/7?view=split&connection=${connection}`)
  })

  it("connects nothing that this browser didn't start", async () => {
    const browser = openBrowser()
    const back = browser.keepCookies(await signIn.finish(browser.toRequest(`${CONNECT}/callback?code=evil&state=evil`)))

    expect(readLocation(back)).toBe(`${ADDRESS}/?connection=interrupted`)
    expect(await findAccount(browser)).toBeUndefined()

    await signIn.finish(browser.toRequest(CONNECT)).then(browser.keepCookies)
    const forged = await signIn.finish(browser.toRequest(`${CONNECT}/callback?code=evil&state=evil`))

    expect(readLocation(forged)).toBe(`${ADDRESS}/?connection=interrupted`)
  })

  it("connects nothing at another service than the one that someone left for", async () => {
    const browser = openBrowser()
    const start = browser.keepCookies(await signIn.finish(browser.toRequest(CONNECT)))
    const state = new URL(readLocation(start)!).searchParams.get("state")
    const path = `/auth/connections/anvil.example/callback?code=one&state=${state}`

    expect(readLocation(await signIn.finish(browser.toRequest(path)))).toBe(`${ADDRESS}/?connection=interrupted`)
  })

  it("connects nothing when someone else has signed in meanwhile", async () => {
    const browser = openBrowser()
    const start = browser.keepCookies(await signIn.finish(browser.toRequest(CONNECT)))
    const state = new URL(readLocation(start)!).searchParams.get("state")
    person = { ...ADA, id: "user_eve" }

    const back = browser.keepCookies(
      await signIn.finish(browser.toRequest(`${CONNECT}/callback?code=one&state=${state}`))
    )

    expect(readLocation(back)).toBe(`${ADDRESS}/?connection=interrupted`)
    expect(await findAccount(browser)).toBeUndefined()
  })

  it("says so when a code was used before, and when the service isn't answering", async () => {
    vi.spyOn(console, "error").mockReturnValue()
    await connect(openBrowser())

    expect(readLocation(await connect(openBrowser()))).toContain("connection=interrupted")

    forge.trouble.isSilent = true
    expect(readLocation(await connect(openBrowser()))).toContain("connection=unavailable")
  })

  it.each(["https://evil.example", "//evil.example", "javascript:alert(1)"])("never leads to %s", async (page) => {
    expect(readLocation(await connect(openBrowser(), { page }))).toBe(`${ADDRESS}/?connection=connected`)
  })
})

describe("a token that has ended", () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ["Date"] }))

  it("is renewed once, also for requests that left with the same cookie", async () => {
    const browser = openBrowser()
    await connect(browser)
    vi.advanceTimersByTime(9 * HOUR)
    const sessions = await Promise.all([1, 2, 3].map(() => readSession(browser)))

    // A page that needs no token doesn't renew it.
    expect(forge.renewals()).toBe(0)

    const tokens = await Promise.all(
      sessions.map(({ reviewer }) => reviewer.accounts.get("forge.example")!.findToken())
    )

    expect(tokens).toEqual(["token-2", "token-2", "token-2"])
    expect(await (await findAccount(browser))!.findToken()).toBe("token-2")
    expect(forge.renewals()).toBe(1)

    const [cookie = ""] = sessions[0]!.readCookies()
    browser.keepCookies(new Response(null, { headers: { "set-cookie": cookie } }))

    // Another computer that the Worker runs on only knows the cookie.
    expect(await (await findAccount(browser, openAccounts()))!.findToken()).toBe("token-2")
    vi.advanceTimersByTime(9 * HOUR)
    expect(await (await findAccount(browser, openAccounts()))!.findToken()).toBe("token-3")
  })

  it("is renewed once when requests reach several computers at the same time", async () => {
    const browser = openBrowser()
    await connect(browser)
    vi.advanceTimersByTime(9 * HOUR)
    const accounts = await Promise.all([1, 2, 3].map(() => findAccount(browser, openAccounts())))

    expect(await Promise.all(accounts.map((account) => account!.findToken()))).toEqual([
      "token-2",
      "token-2",
      "token-2"
    ])
    expect(forge.renewals()).toBe(1)
  })

  it("reaches everyone when the service needs a while to answer", async () => {
    const browser = openBrowser()
    await connect(browser)
    const waitForReal = setTimeout
    vi.useFakeTimers({ toFake: ["Date", "setTimeout"] })
    vi.advanceTimersByTime(9 * HOUR)
    const quickForge = { ...forge.accounts }

    vi.spyOn(forge.accounts, "renew").mockImplementation(async (account) => {
      await new Promise((resolve) => setTimeout(resolve, 8000))

      return quickForge.renew(account)
    })

    const accounts = await Promise.all([1, 2].map(() => findAccount(browser, openAccounts())))
    let isWaiting = true

    const answers = Promise.allSettled(accounts.map((account) => account!.findToken())).finally(() => {
      isWaiting = false
    })

    while (isWaiting) {
      await vi.advanceTimersByTimeAsync(500)
      // Encrypting takes a moment of real time.
      await new Promise((resolve) => waitForReal(resolve, 5))
    }

    expect(await answers).toEqual([
      { status: "fulfilled", value: "token-2" },
      { status: "fulfilled", value: "token-2" }
    ])
    expect(forge.renewals()).toBe(1)
  })

  it("is in the database only for a moment, and nobody can read it there", async () => {
    const browser = openBrowser()
    await connect(browser)
    vi.advanceTimersByTime(9 * HOUR)
    await (await findAccount(browser))!.findToken()
    const readRows = async () => (await database.prepare("select * from renewals").all()).results
    const [row] = await readRows()

    expect(row).toMatchObject({ id: expect.any(String), result: expect.any(String) })
    expect(JSON.stringify(row)).not.toMatch(/token-|next-|ada-on-forge|user_ada|ada@/)

    vi.advanceTimersByTime(9 * HOUR)
    await (await findAccount(browser))!.findToken()

    expect(await readRows()).toHaveLength(1)
  })

  it("can be renewed again when the computer that began it is gone", async () => {
    const browser = openBrowser()
    await connect(browser)
    vi.advanceTimersByTime(9 * HOUR)
    const renew = vi.spyOn(forge.accounts, "renew").mockReturnValueOnce(new Promise(() => undefined))
    void (await findAccount(browser, openAccounts()))!.findToken()
    await vi.waitFor(() => expect(renew).toHaveBeenCalledOnce())
    vi.advanceTimersByTime(16_000)

    expect(await (await findAccount(browser, openAccounts()))!.findToken()).toBe("token-2")
  })

  it("asks for a new connection when the service gives no other token", async () => {
    const browser = openBrowser()
    await connect(browser)
    vi.advanceTimersByTime(9 * HOUR)
    forge.trouble.isOver = true

    expect(await (await findAccount(browser))!.findToken()).toBeNull()
    expect(await readAccount(browser)).toMatchObject({
      connections: [{ account: "ada-on-forge", state: "expired" }]
    })

    forge.trouble.isOver = false
    await connect(browser, { answer: "code=two" })
    expect(await readAccount(browser)).toMatchObject({ connections: [{ state: "connected" }] })
  })

  it("isn't lost while the service isn't answering", async () => {
    const browser = openBrowser()
    await connect(browser)
    vi.advanceTimersByTime(9 * HOUR)
    forge.trouble.isSilent = true

    await expect((await findAccount(browser))!.findToken()).rejects.toThrow("Forge is down")
    expect(await readAccount(browser)).toMatchObject({ connections: [{ state: "connected" }] })

    forge.trouble.isSilent = false
    expect(await (await findAccount(browser))!.findToken()).toBe("token-2")
  })
})

describe("disconnecting", () => {
  it("takes the permission back at the service, and forgets the account", async () => {
    const browser = openBrowser()
    await connect(browser)
    const answer = browser.keepCookies(await signIn.finish(toDelete(browser)))

    expect(answer.status).toBe(204)
    expect(forge.disconnected).toEqual(["token-1"])
    expect(browser.cookies.size).toBe(0)
    expect((await signIn.finish(toDelete(browser))).status).toBe(204)
  })

  it("works after the token has ended", async () => {
    vi.useFakeTimers({ toFake: ["Date"] })
    const browser = openBrowser()
    await connect(browser)
    vi.advanceTimersByTime(9 * HOUR)
    browser.keepCookies(await signIn.finish(toDelete(browser)))

    expect(forge.disconnected).toEqual(["token-2"])
    expect(browser.cookies.size).toBe(0)
  })

  it("keeps the account when the service isn't answering, so that people can try again", async () => {
    vi.spyOn(console, "error").mockReturnValue()
    const browser = openBrowser()
    await connect(browser)
    forge.trouble.isSilent = true
    const answer = browser.keepCookies(await signIn.finish(toDelete(browser)))

    expect(answer.status).toBe(503)
    expect(await answer.json()).toEqual({ message: "Forge isn’t answering right now. Try again in a minute." })
    expect(await findAccount(browser)).toBeDefined()
  })

  it("isn't possible from another website", async () => {
    const browser = openBrowser()
    await connect(browser)

    expect((await signIn.finish(toDelete(browser, "https://evil.example"))).status).toBe(403)
    expect(forge.disconnected).toEqual([])
  })
})

describe("someone who is signed out", () => {
  it("signs in first, and then goes on to connect", async () => {
    person = null

    expect(readLocation(await signIn.finish(openBrowser().toRequest(CONNECT)))).toBe(
      `/sign-in?page=${ADDRESS}${CONNECT}`
    )
    expect((await signIn.finish(openBrowser().toRequest("/auth/account"))).status).toBe(401)
    expect((await signIn.finish(toDelete(openBrowser()))).status).toBe(401)
  })

  it("isn't sent anywhere while nobody can tell who they are", async () => {
    person = "unknown"

    expect((await signIn.finish(openBrowser().toRequest(CONNECT))).status).toBe(503)
    expect((await signIn.finish(openBrowser().toRequest("/auth/account"))).status).toBe(503)
  })
})

it("sends a renewed session along with every answer", async () => {
  sessionCookies = ["session=new; Max-Age=60"]
  const browser = openBrowser()
  const answer = await signIn.finish(browser.toRequest("/auth/account"))

  expect(answer.headers.getSetCookie()).toEqual(sessionCookies)
  expect((await connect(browser)).headers.getSetCookie()).toEqual([
    ...sessionCookies,
    expect.any(String),
    expect.any(String)
  ])
})

it("leaves every other address to the sign-in", async () => {
  for (const path of [
    "/auth/callback",
    "/auth/connections/elsewhere.example",
    "/auth/connections/forge.example/other"
  ]) {
    expect(await (await signIn.finish(openBrowser().toRequest(path))).text()).toBe("another address")
  }
})
