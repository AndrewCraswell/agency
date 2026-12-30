import { runsIn } from "@better-apps/refracto/adapters/objectStorage"
import { projectObjects } from "@better-apps/refracto/adapters/projectObjects"
import type { RepositoryHost } from "@better-apps/refracto/contracts/repositoryHost"
import type { TerminalStart, TerminalToken } from "@better-apps/refracto/review/terminalSignIn"
import type { WorkOS } from "@workos-inc/node"
import { createEmulator, type Emulator } from "@workos/emulate"
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { comments } from "./comments.ts"
import { withConnectedAccounts } from "./connectedAccounts.ts"
import { connectWorkos } from "./connectWorkos.ts"
import { createOrganization } from "./createOrganization.ts"
import { createDashboard } from "./dashboard.ts"
import { fingerprintWith } from "./fingerprint.ts"
import { memoryBucket } from "./fixtures/memoryBucket.ts"
import { memoryDatabase } from "./fixtures/memoryDatabase.ts"
import { openBrowser as openBrowserAt } from "./fixtures/openBrowser.ts"
import { repositoriesWith } from "./fixtures/repositories.ts"
import { run } from "./fixtures/shopRun.ts"
import { hostedProjects } from "./hostedProjects.ts"
import { organizationPages } from "./organizationPages.ts"
import { organizationRecords, type OrganizationRecords, type D1Database } from "./organizationRecords.ts"
import { projectPeople } from "./projectPeople.ts"
import { r2Binding } from "./r2Binding.ts"
import { reviewers } from "./reviewers.ts"
import { runRows } from "./runRows.ts"
import { sharedRenewals } from "./sharedRenewals.ts"
import { storybookSite } from "./storybookSite.ts"
import { withTerminals } from "./terminalSignIn.ts"
import { workosMembers } from "./workosMembers.ts"
import { workosSignIn } from "./workosSignIn.ts"

const ADDRESS = "https://refracto.example.com"
const SECRET = "a-long-secret-that-only-this-test-knows"
const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const LAPTOP = { computer: "ADA-LAPTOP", system: "windows" }
const SIGNED_OUT = { message: "You’re signed out. Reload the page to sign in.", code: "signedOut" }

let emulator: Emulator
let workos: WorkOS
let database: D1Database
let records: OrganizationRecords
let bucket: ReturnType<typeof memoryBucket>
let dashboard: ReturnType<typeof createDashboard>
let people: Map<string, string>
let shop: string

/** Nobody can push to its repositories, so only roles count. */
const forge: RepositoryHost = {
  name: "Forge",
  address: "forge.example",
  readAccess: async () => ({ canRead: false, canPush: false, isPrivate: true }),
  checkProof: async () => null,
  files: () => ({
    list: async () => [],
    read: async (_commit, paths) => paths.map(() => null),
    findNewestCommit: async () => "abc",
    commit: async () => ({ isSaved: true, commit: "abc" })
  }),
  findPullRequests: async () => new Map(),
  proposals: () => ({ find: async () => null, open: async () => ({ kind: "branchRefused" }) }),
  workflowRuns: () => {
    throw new Error("Nothing here starts a run.")
  },
  repositories: () => repositoriesWith()
}

/** Each has its own memory, as each of the computers that the Worker runs on. */
function openDashboard(secret = SECRET) {
  const objects = r2Binding(bucket)
  const members = workosMembers(workos)

  const projects = hostedProjects({
    hideAddress: fingerprintWith("only-for-this-test"),
    objects,
    records,
    members,
    hosts: new Map([[forge.address, forge]]),
    findDomain: async () => null,
    comments: comments(database),
    reviewers: reviewers(database),
    rows: runRows(database),
    openPeople: projectPeople({ workos, records })
  })

  const site = storybookSite({
    objects,
    findProject: projects.findPlace,
    dashboardUrl: ADDRESS,
    siteUrl: "https://*.storybooks.example",
    secret
  })

  return createDashboard({
    assets: { fetch: async () => new Response("the app") },
    signIn: withConnectedAccounts({
      address: ADDRESS,
      secret,
      database,
      renewOnce: sharedRenewals(database),
      services: new Map(),
      signIn: withTerminals({
        address: ADDRESS,
        secret,
        workos,
        database,
        signIn: workosSignIn({ address: ADDRESS, secret, workos })
      })
    }),
    findProject: async (id) => (id ? projects.findPages(id, site) : null),
    organization: organizationPages({ workos, records, members, settleRuns: () => Promise.resolve() })
  })
}

interface Fields {
  readonly [name: string]: string | boolean | null | Fields
}

const openBrowser = () => openBrowserAt(ADDRESS)

type Browser = ReturnType<typeof openBrowser>

const emailOf = (name: string) => `${name}@example.com`

async function addPerson(name: string): Promise<string> {
  const { id } = await workos.userManagement.createUser({ email: emailOf(name), firstName: name, emailVerified: true })
  people.set(name, id)

  return id
}

/** Sends something from our own page, with the cookies of the browser. */
const post = async (browser: Browser, path: string, body: Fields, origin = ADDRESS) =>
  browser.keepCookies(
    await dashboard(
      browser.toRequest(path, {
        method: "POST",
        headers: { "content-type": "application/json", origin },
        body: JSON.stringify(body)
      })
    )
  )

/** Signs in with a code by email. */
async function signInWithBrowser(name: string): Promise<Browser> {
  const browser = openBrowser()
  const email = emailOf(name)
  const { code } = await workos.userManagement.createMagicAuth({ email })
  const answer = await post(browser, "/auth/session", { email, code })
  expect(answer.status).toBe(204)

  return browser
}

/** Sends something from a terminal. It has no cookies, and names no website. */
const sendFromTerminal = (path: string, body: Fields, address = "203.0.113.7") =>
  dashboard(
    new Request(`${ADDRESS}${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": address },
      body: JSON.stringify(body)
    })
  )

const startSignIn = async (): Promise<TerminalStart> => (await sendFromTerminal("/auth/terminal", LAPTOP)).json()
const fetchToken = (secret: string) => sendFromTerminal("/auth/terminal/token", { secret })

const answerCode = (browser: Browser, code: string, isApproved = true) =>
  post(browser, "/auth/terminal/answer", { code, isApproved })

const describeCode = (code: string, browser = openBrowser()) => post(browser, "/auth/terminal/code", { code })

async function signInWithTerminal(browser: Browser): Promise<string> {
  const { secret, code } = await startSignIn()
  expect((await answerCode(browser, code)).status).toBe(204)
  const { token }: TerminalToken = await (await fetchToken(secret)).json()

  return token
}

function askWith(token: string, path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  headers.set("authorization", `Bearer ${token}`)

  return dashboard(new Request(`${ADDRESS}${path}`, { ...init, headers }))
}

const readStatus = async (token: string) => (await askWith(token, "/auth/account")).status
const readBrowserStatus = async (browser: Browser) => (await dashboard(browser.toRequest("/auth/account"))).status

/** Skips time for our own server. WorkOS gets the same clock, because it runs in this process. */
const wait = (milliseconds: number) => vi.setSystemTime(Date.now() + milliseconds)

/** Everything that the database has, as someone would see it who has stolen it. */
async function readDatabase(): Promise<string> {
  const tables = await Promise.all(
    ["terminals", "terminal_sign_ins", "tries"].map((table) => database.prepare(`select * from ${table}`).all())
  )

  return JSON.stringify(tables)
}

const readTokens = async () => (await database.prepare("select * from terminals").all()).results

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] })
  const roles = ["admin", "reviewer", "viewer"].map((slug) => ({ slug, name: slug }))
  emulator = await createEmulator({ port: 0, seed: { roles } })
  workos = connectWorkos({
    clientId: "client_refracto",
    apiKey: emulator.apiKey,
    server: { apiHostname: "localhost", port: Number(new URL(emulator.url).port), https: false }
  })
  database = await memoryDatabase()
  records = organizationRecords(database)
  bucket = memoryBucket()
  people = new Map()

  const contoso = await createOrganization({ workos, records, name: "Contoso", founderId: await addPerson("ada") })
  await addPerson("kim")
  const place = { host: forge.address, repositoryId: "shop", repository: "git/shop", folder: "" }
  shop = (await records.addProject({ organizationId: contoso, name: "shop", ...place, isOpenToEveryone: true }))!
  await runsIn(projectObjects(r2Binding(bucket), { organization: contoso, project: shop })).saveRun(run)
  dashboard = openDashboard()
})

afterEach(async () => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  await emulator.close()
})

describe("signing in from a terminal", () => {
  it("gives the terminal a token of its own after someone says yes in the browser", async () => {
    const { secret, code, page, link, secondsLeft } = await startSignIn()

    expect(code).toMatch(/^[B-DF-HJ-NP-TV-XZ]{4}-[B-DF-HJ-NP-TV-XZ]{4}$/)
    expect({ page, link, secondsLeft }).toEqual({
      page: `${ADDRESS}/terminal`,
      link: `${ADDRESS}/terminal#${code}`,
      secondsLeft: 300
    })
    expect((await fetchToken(secret)).status).toBe(202)

    const described = await describeCode(code)
    expect(await described.json()).toEqual({ ...LAPTOP, secondsLeft: 300, connects: null })

    const browser = await signInWithBrowser("ada")
    expect((await fetchToken(secret)).status).toBe(202)
    expect((await answerCode(browser, code)).status).toBe(204)

    const answer = await fetchToken(secret)
    const { token, endsAt }: TerminalToken = await answer.json()

    expect(answer.headers.get("cache-control")).toBe("no-store")
    expect(new Date(endsAt).getTime() - Date.now()).toBeCloseTo(90 * DAY, -4)
    expect(await (await askWith(token, "/auth/account")).json()).toEqual({
      id: people.get("ada"),
      name: "ada",
      email: emailOf("ada"),
      connections: []
    })
  })

  it("takes a code in small letters and without its hyphen", async () => {
    const { code } = await startSignIn()

    expect((await describeCode(code.toLowerCase().replace("-", " "))).status).toBe(200)
  })

  it("shows the computer's name without signs that nobody can see", async () => {
    const start = await sendFromTerminal("/auth/terminal", { computer: " \u202EADA\u0007 ", system: null })
    const { code }: TerminalStart = await start.json()

    expect(await (await describeCode(code)).json()).toMatchObject({ computer: "ADA", system: null })
    expect((await sendFromTerminal("/auth/terminal", { computer: " \u200B ", system: null })).status).toBe(400)
  })

  it("tells the terminal when someone says no", async () => {
    const browser = await signInWithBrowser("ada")
    const { secret, code } = await startSignIn()
    await answerCode(browser, code, false)

    const answer = await fetchToken(secret)

    expect(answer.status).toBe(403)
    expect(await answer.json()).toMatchObject({ reason: "declined" })
    expect(await readTokens()).toEqual([])
  })

  it("tells the page when the terminal has stopped waiting", async () => {
    const browser = await signInWithBrowser("ada")
    const { secret, code } = await startSignIn()
    await sendFromTerminal("/auth/terminal/stop", { secret })

    expect(await (await describeCode(code)).json()).toMatchObject({ reason: "stopped" })
    expect(await (await answerCode(browser, code)).json()).toMatchObject({ reason: "stopped" })
    expect((await fetchToken(secret)).status).toBe(410)
  })

  it("keeps the browser and each terminal apart", async () => {
    const browser = await signInWithBrowser("ada")
    const [first, second] = [await signInWithTerminal(browser), await signInWithTerminal(browser)]

    expect(first).not.toBe(second)
    expect((await askWith(first, "/auth/terminal", { method: "DELETE" })).status).toBe(204)
    expect([await readStatus(first), await readStatus(second), await readBrowserStatus(browser)]).toEqual([
      401, 200, 200
    ])

    await post(browser, "/auth/sign-out", {})

    expect(await readStatus(second)).toBe(200)
    expect(await readBrowserStatus(browser)).toBe(401)
  })
})

describe("a code", () => {
  it("works once, and its secret too", async () => {
    const browser = await signInWithBrowser("ada")
    const other = await signInWithBrowser("kim")
    const { secret, code } = await startSignIn()
    await answerCode(browser, code)

    const again = await answerCode(other, code)
    expect(again.status).toBe(410)
    expect(await again.json()).toMatchObject({ reason: "used" })

    const answers = await Promise.all([fetchToken(secret), fetchToken(secret), fetchToken(secret)])
    expect(answers.filter(({ status }) => status === 200)).toHaveLength(1)
    expect(answers.filter(({ status }) => status === 410)).toHaveLength(2)

    const tokens = await readTokens()
    expect(tokens).toEqual([expect.objectContaining({ user_id: people.get("ada") })])
  })

  it("ends after five minutes, whether someone has said yes or not", async () => {
    const browser = await signInWithBrowser("ada")
    const [late, forgotten] = [await startSignIn(), await startSignIn()]
    await answerCode(browser, forgotten.code)
    wait(5 * MINUTE)

    expect((await describeCode(late.code)).status).toBe(404)
    expect((await answerCode(browser, late.code)).status).toBe(404)
    expect(await (await fetchToken(late.secret)).json()).toMatchObject({ reason: "expired" })
    expect((await fetchToken(forgotten.secret)).status).toBe(410)

    await startSignIn()
    expect((await database.prepare("select * from terminal_sign_ins").all()).results).toHaveLength(1)
  })

  it("gives nothing without the secret that the terminal keeps", async () => {
    const browser = await signInWithBrowser("ada")
    const { code } = await startSignIn()
    await answerCode(browser, code)

    expect((await fetchToken(code)).status).toBe(410)
    expect((await fetchToken("")).status).toBe(410)
  })

  it("makes people wait a minute after five wrong ones, even with the right one", async () => {
    const browser = await signInWithBrowser("ada")
    const { code } = await startSignIn()

    for (const wrong of ["BBBB-BBBB", "CCCC-CCCC", "DDDD-DDDD"]) {
      expect((await answerCode(browser, wrong)).status).toBe(404)
    }

    // One that is right doesn't forgive the wrong ones, or anyone could guess on with a code of their own.
    expect((await answerCode(browser, (await startSignIn()).code)).status).toBe(204)
    expect((await answerCode(browser, "FFFF-FFFF")).status).toBe(404)
    expect((await answerCode(browser, "GGGG-GGGG")).status).toBe(404)
    wait(20_000)

    const refused = await answerCode(browser, code)
    expect(refused.status).toBe(429)
    expect(refused.headers.get("retry-after")).toBe("40")
    expect(await refused.json()).toMatchObject({ reason: "tooManyTries" })

    // Someone else doesn't have to wait.
    expect((await describeCode(code)).status).toBe(200)

    wait(40_000)
    expect((await answerCode(browser, code)).status).toBe(204)
  })

  it("limits people who aren't signed in by their address, also when they try all at once", async () => {
    const wrong = (address: string) =>
      dashboard(
        new Request(`${ADDRESS}/auth/terminal/code`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: ADDRESS, "cf-connecting-ip": address },
          body: JSON.stringify({ code: "BBBB-BBBB" })
        })
      )

    const answers = await Promise.all(Array.from({ length: 12 }, () => wrong("203.0.113.9")))

    expect(answers.filter(({ status }) => status === 404)).toHaveLength(5)
    expect(answers.filter(({ status }) => status === 429)).toHaveLength(7)
    expect((await wrong("203.0.113.10")).status).toBe(404)
  })

  it("can't be made without an end", async () => {
    const answers = await Promise.all(Array.from({ length: 31 }, () => sendFromTerminal("/auth/terminal", LAPTOP)))

    expect(answers.filter(({ status }) => status === 429)).toHaveLength(1)
  })
})

describe("a token", () => {
  let browser: Browser
  let token: string

  beforeEach(async () => {
    browser = await signInWithBrowser("ada")
    token = await signInWithTerminal(browser)
  })

  it("ends after 90 days", async () => {
    wait(90 * DAY - MINUTE)
    expect(await readStatus(token)).toBe(200)

    wait(MINUTE)
    expect(await readStatus(token)).toBe(401)

    // It is deleted when the next one starts.
    await startSignIn()
    expect(await readTokens()).toEqual([])
  })

  it("is refused when nobody has made it, and never falls back to the browser's cookies", async () => {
    const madeUp = `refracto_${"a".repeat(43)}`
    const answer = await askWith(madeUp, `/projects/${shop}/api/runs`)

    expect(answer.status).toBe(401)
    expect(await answer.json()).toEqual(SIGNED_OUT)

    for (const authorization of [`Bearer ${madeUp}`, `Basic ${token}`, "Bearer", token]) {
      const request = browser.toRequest(`/projects/${shop}/api/runs`, { headers: { authorization } })

      expect((await dashboard(request)).status).toBe(401)
    }
  })

  it("is worth nothing on a server with another secret", async () => {
    dashboard = openDashboard("another-secret-with-more-than-32-characters")

    expect(await readStatus(token)).toBe(401)
  })

  it("stops working at once when it is taken back", async () => {
    expect(await readStatus(token)).toBe(200)
    await askWith(token, "/auth/terminal", { method: "DELETE" })

    expect(await readStatus(token)).toBe(401)
    expect(await readStatus(token)).toBe(401)
  })

  it("can be taken back from another computer, and only by the same person", async () => {
    const kim = await signInWithBrowser("kim")
    const ofKim = await signInWithTerminal(kim)
    const forgotten = await startSignIn()
    await answerCode(browser, forgotten.code)

    const takeBackAll = (from: Browser, origin = ADDRESS) =>
      dashboard(
        from.toRequest("/auth/terminals", {
          method: "DELETE",
          headers: { "content-type": "application/json", origin }
        })
      )

    expect((await takeBackAll(browser, "https://evil.example")).status).toBe(403)
    expect((await takeBackAll(openBrowser())).status).toBe(401)
    expect((await takeBackAll(kim)).status).toBe(204)
    expect([await readStatus(token), await readStatus(ofKim)]).toEqual([200, 401])

    expect((await takeBackAll(browser)).status).toBe(204)
    expect(await readStatus(token)).toBe(401)
    // It was approved already, but its terminal hadn't come for it yet.
    expect((await fetchToken(forgotten.secret)).status).toBe(410)
    expect(await readBrowserStatus(browser)).toBe(200)

    const another = await signInWithTerminal(browser)
    expect((await askWith(another, "/auth/terminals", { method: "DELETE" })).status).toBe(204)
    expect(await readStatus(another)).toBe(401)
  })

  it("isn't left over when all are taken back while a terminal comes for it", async () => {
    const { secret, code } = await startSignIn()
    await answerCode(browser, code)
    const runAll = database.batch.bind(database)

    vi.spyOn(database, "batch").mockImplementationOnce(async (statements) => {
      const answers = await runAll(statements)
      // The approval is used up, and the terminal hasn't heard back yet.
      await askWith(token, "/auth/terminals", { method: "DELETE" })

      return answers
    })

    const late: TerminalToken = await (await fetchToken(secret)).json()

    expect(await readStatus(late.token)).toBe(401)
    expect(await readTokens()).toEqual([])
  })

  it("can't say yes to another terminal", async () => {
    const { code } = await startSignIn()

    const answer = await askWith(token, "/auth/terminal/answer", {
      method: "POST",
      headers: { "content-type": "application/json", origin: ADDRESS },
      body: JSON.stringify({ code, isApproved: true })
    })

    expect(answer.status).toBe(401)
  })

  it("says that sign-in isn't working while WorkOS is silent", async () => {
    vi.spyOn(console, "error").mockReturnValue(undefined)
    vi.spyOn(workos.userManagement, "getUser").mockRejectedValue(new TypeError("fetch failed"))

    expect((await askWith(token, `/projects/${shop}/api/runs`)).status).toBe(503)
  })
})

describe("what someone may do with a token", () => {
  const organization = () => `/projects/${shop}/api/organization`

  const review = (token: string) =>
    askWith(token, `/projects/${shop}/api/runs/${run.id}/review`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ verdicts: {}, acceptedIssues: {}, note: "" })
    })

  it("is what they may do in the browser", async () => {
    const ada = await signInWithTerminal(await signInWithBrowser("ada"))
    const kim = await signInWithTerminal(await signInWithBrowser("kim"))

    expect((await askWith(ada, `/projects/${shop}/api/runs`)).status).toBe(200)
    expect((await askWith(ada, organization())).status).toBe(200)
    // Without the address of a website, this would be refused for a browser. Here, only the account is missing.
    expect(await (await review(ada)).json()).toMatchObject({ reason: "notConnected" })

    expect((await askWith(kim, `/projects/${shop}/api/runs`)).status).toBe(404)
    expect((await askWith(kim, organization())).status).toBe(404)
    expect((await review(kim)).status).toBe(404)
  })

  it("ends at once for someone whom an admin has removed", async () => {
    const token = await signInWithTerminal(await signInWithBrowser("ada"))
    expect((await askWith(token, organization())).status).toBe(200)

    await database
      .prepare(
        "insert into removed_people (organization_id, user_id, email, created_at) select id, ?, ?, 0 from organizations"
      )
      .bind(people.get("ada")!, emailOf("ada"))
      .run()

    expect((await askWith(token, organization())).status).toBe(404)
    expect((await review(token)).status).toBe(404)
    dashboard = openDashboard()
    expect((await askWith(token, `/projects/${shop}/api/runs`)).status).toBe(404)
  })

  it("ends for someone whose account is gone, or whose address isn't confirmed", async () => {
    const [ada, kim] = [
      await signInWithTerminal(await signInWithBrowser("ada")),
      await signInWithTerminal(await signInWithBrowser("kim"))
    ]

    expect([await readStatus(ada), await readStatus(kim)]).toEqual([200, 200])

    await workos.userManagement.deleteUser(people.get("ada")!)
    const user = await workos.userManagement.getUser(people.get("kim")!)
    vi.spyOn(workos.userManagement, "getUser").mockResolvedValueOnce({ ...user, emailVerified: false })
    wait(MINUTE)

    expect(await readStatus(kim)).toBe(401)
    expect(await readStatus(ada)).toBe(401)
  })
})

describe("other websites", () => {
  it("can't say yes, look at a code, or start anything", async () => {
    const browser = await signInWithBrowser("ada")
    const { secret, code } = await startSignIn()

    for (const path of ["code", "answer"]) {
      const answer = await post(browser, `/auth/terminal/${path}`, { code, isApproved: true }, "https://evil.example")

      expect(answer.status).toBe(403)
    }

    // A form can send this without asking the server first.
    for (const path of ["", "/token", "/stop"]) {
      const request = browser.toRequest(`/auth/terminal${path}`, {
        method: "POST",
        headers: { "content-type": "text/plain", origin: "https://evil.example" },
        body: JSON.stringify({ secret, ...LAPTOP })
      })

      expect((await dashboard(request)).status).toBe(415)
    }

    expect((await fetchToken(secret)).status).toBe(202)
  })

  it("can't change anything with the browser's cookies", async () => {
    const browser = await signInWithBrowser("ada")

    const answer = await post(
      browser,
      `/projects/${shop}/api/runs/${run.id}/review`,
      { verdicts: {}, acceptedIssues: {} },
      "https://evil.example"
    )

    expect(answer.status).toBe(403)
  })

  it("say nothing by opening the page, because that needs a click", async () => {
    const browser = await signInWithBrowser("ada")
    const { secret, code } = await startSignIn()
    await dashboard(browser.toRequest(`/terminal?code=${code}`))
    await dashboard(browser.toRequest(`/auth/terminal/answer?code=${code}&isApproved=true`))

    expect((await fetchToken(secret)).status).toBe(202)
  })
})

describe("secrets", () => {
  it("are never in the database or in the log", async () => {
    const log = vi.spyOn(console, "error").mockReturnValue(undefined)
    const browser = await signInWithBrowser("ada")
    const waiting = await startSignIn()
    const token = await signInWithTerminal(browser)
    await answerCode(browser, "BBBB-BBBB")

    const secrets = [token, waiting.secret, waiting.code, waiting.code.replace("-", ""), "203.0.113.7", "BBBBBBBB"]
    const saved = await readDatabase()

    expect(secrets.filter((secret) => saved.includes(secret))).toEqual([])

    for (const table of ["terminals", "terminal_sign_ins"]) {
      await database.prepare(`drop table ${table}`).run()
    }

    expect((await askWith(token, `/projects/${shop}/api/runs`)).status).toBe(503)
    expect((await fetchToken(waiting.secret)).status).toBe(503)
    expect((await describeCode(waiting.code)).status).toBe(503)
    expect(log).toHaveBeenCalledTimes(3)

    const logged = log.mock.calls.flat().map((entry) => (entry instanceof Error ? describeError(entry) : String(entry)))

    expect(secrets.filter((secret) => logged.join("\n").includes(secret))).toEqual([])
  })
})

/** Everything that a log would show of an error. */
const describeError = (error: Error): string =>
  [error.stack, JSON.stringify(error), error.cause instanceof Error ? describeError(error.cause) : ""].join("\n")
