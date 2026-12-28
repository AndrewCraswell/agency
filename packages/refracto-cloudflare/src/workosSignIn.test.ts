import { createEmulator, type Emulator, type EmulatorSeedConfig } from "@workos/emulate"
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test"
import { connectWorkos } from "./connectWorkos.ts"
import { openBrowser as openBrowserAt } from "./fixtures/openBrowser.ts"
import { workosSignIn, type WorkosSignInOptions } from "./workosSignIn.ts"

const ADDRESS = "https://refracto.example.com"
const CLIENT = "client_refracto"
const SECRET = "a-long-secret-that-only-this-test-knows"

const ADA = {
  email: "ada@contoso.example",
  first_name: "Ada",
  last_name: "Kowalski",
  password: "x",
  email_verified: true
}

let workos: Emulator
let signIn: ReturnType<typeof workosSignIn>

const onSignIn = vi.fn<(person: { id: string; name: string }) => Promise<void>>(async () => undefined)

const openBrowser = () => openBrowserAt(ADDRESS)

type Browser = ReturnType<typeof openBrowser>

async function startWorkos(seed: EmulatorSeedConfig = { users: [ADA] }) {
  workos = await createEmulator({ port: 0, seed, allowedRedirectHosts: ["refracto.example.com"] })
  signIn = openSignIn()
}

/** Each has its own memory, as each of the computers that the Worker runs on. */
const openSignIn = (secret = SECRET, options: Partial<WorkosSignInOptions> = {}) =>
  workosSignIn({
    ...options,
    address: ADDRESS,
    secret,
    onSignIn,
    workos: connectWorkos({
      clientId: CLIENT,
      apiKey: workos.apiKey,
      server: { apiHostname: "localhost", port: Number(new URL(workos.url).port), https: false }
    })
  })

beforeEach(async () => {
  onSignIn.mockClear()
  await startWorkos()
})

afterEach(async () => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  await workos.close()
})

interface WorkosFields {
  [name: string]: string | number | WorkosFields
}

async function askWorkos<Answer>(path: string, body?: WorkosFields): Promise<Answer> {
  const response = await fetch(`${workos.url}${path}`, {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${workos.apiKey}`, "content-type": "application/json" },
    ...(body && { body: JSON.stringify(body) })
  })

  return response.json()
}

/** Goes to GitHub and back. The stand-in agrees at once, as the first of its people. */
async function comeBack(browser: Browser, page = "/runs/7?view=split&zoom=2", provider = "github") {
  const start = await signIn.finish(browser.toRequest(`/auth/${provider}?page=${encodeURIComponent(page)}`))
  browser.keepCookies(start)
  const address = new URL(start.headers.get("location")!)
  const answer = await fetch(address, { redirect: "manual" })
  const back = await signIn.finish(browser.toRequest(answer.headers.get("location")!))

  return { address, back: browser.keepCookies(back) }
}

async function readSession(request: Request, from = signIn) {
  const session = await from.findSession(request)

  if (!session || session === "unknown") {
    throw new Error("Expected someone who is signed in.")
  }

  return session
}

const readLocation = (response: Response) => response.headers.get("location")
const readMessage = async (response: Response) => (await response.json()).message

/** WorkOS sends the code by email. */
async function readCode(email: string): Promise<string> {
  const { data } = await askWorkos<{ data: { data: { id: string; email: string } }[] }>(
    "/events?events=magic_auth.created&order=desc"
  )

  const { id } = data.find((event) => event.data.email === email)!.data
  const { code } = await askWorkos<{ code: string }>(`/user_management/magic_auth/${id}`)

  return code
}

it.each([
  ["github", "GitHubOAuth"],
  ["google", "GoogleOAuth"]
])("signs people in with %s, and leads back to the page that they asked for", async (name, provider) => {
  const browser = openBrowser()

  expect(await signIn.findSession(browser.toRequest("/runs/7"))).toBeNull()

  const { address, back } = await comeBack(browser, "/runs/7?view=split&zoom=2", name)

  expect(address.searchParams.get("provider")).toBe(provider)
  expect(address.searchParams.get("code_challenge_method")).toBe("S256")
  expect(readLocation(back)).toBe(`${ADDRESS}/runs/7?view=split&zoom=2`)
  const session = await readSession(browser.toRequest("/runs/7"))

  expect(session.reviewer).toEqual({
    id: expect.stringMatching(/^user_/),
    name: "Ada Kowalski",
    email: ADA.email,
    accounts: new Map()
  })
  expect(session.readHeaders()).toEqual([])
})

it("leads only people from GitHub somewhere else first", async () => {
  signIn = openSignIn(SECRET, { afterGithub: (page) => `${ADDRESS}/first?${new URLSearchParams({ page }).toString()}` })
  const page = encodeURIComponent(`${ADDRESS}/runs/7`)

  expect(readLocation((await comeBack(openBrowser(), "/runs/7", "github")).back)).toBe(`${ADDRESS}/first?page=${page}`)
  expect(readLocation((await comeBack(openBrowser(), "/runs/7", "google")).back)).toBe(`${ADDRESS}/runs/7`)
})

it("asks people to sign in on the app's page", async () => {
  expect(readLocation(await signIn.start(new Request(`${ADDRESS}/runs/7?zoom=2`)))).toBe(
    `${ADDRESS}/sign-in?page=%2Fruns%2F7%3Fzoom%3D2`
  )
})

it("signs in someone new with a code by email, and never tells the code itself", async () => {
  const browser = openBrowser()
  const email = "bo@fabrikam.example"
  const sent = await signIn.finish(browser.toPost("/auth/code", { email }))

  expect(sent.status).toBe(204)
  expect(await sent.text()).toBe("")

  const code = await readCode(email)
  const back = browser.keepCookies(await signIn.finish(browser.toPost("/auth/session", { email, code })))

  expect(back.status).toBe(204)
  expect(await signIn.findSession(browser.toRequest("/runs"))).toMatchObject({ reviewer: { name: email, email } })
})

it("doesn't call a code wrong when the organization only allows its own sign-in", async () => {
  const refusal = { error: "sso_required", error_description: "User must authenticate.", connection_ids: ["conn_1"] }
  vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(refusal, { status: 400 }))
  const enter = openBrowser().toPost("/auth/session", { email: ADA.email, code: "123456" })
  const answer = await openSignIn().finish(enter)

  expect(answer.status).toBe(403)
  expect(await readMessage(answer)).toBe("Your organization has its own sign-in, and Refracto can’t open it yet.")
})

it("tells who has signed in, once and with the name that they have now", async () => {
  const browser = openBrowser()
  await comeBack(browser)
  const session = await signIn.findSession(browser.toRequest("/runs"))

  expect(session).toMatchObject({ reviewer: onSignIn.mock.calls[0]![0] })
  expect(onSignIn).toHaveBeenCalledOnce()
})

it("lets people in when nobody can keep their name", async () => {
  vi.spyOn(console, "error").mockReturnValue()
  onSignIn.mockRejectedValueOnce(new Error("The database is away."))
  const browser = openBrowser()
  const { back } = await comeBack(browser, "/runs")

  expect(readLocation(back)).toBe(`${ADDRESS}/runs`)
  expect(console.error).toHaveBeenCalledOnce()
})

it("explains what is wrong with a code", async () => {
  const browser = openBrowser()
  const { email } = ADA
  const enter = (code: string) => signIn.finish(browser.toPost("/auth/session", { email, code }))
  await signIn.finish(browser.toPost("/auth/code", { email }))
  const code = await readCode(email)
  const wrong = code === "123456" ? "654321" : "123456"
  const answer = await enter(wrong)

  expect(answer.status).toBe(400)
  expect(await readMessage(answer)).toBe("This code isn’t right. Check the email.")

  await enter(wrong)
  await enter(wrong)
  const locked = await enter(code)

  expect(locked.status).toBe(410)
  expect(await readMessage(locked)).toBe("That was the wrong code too many times. Get a new one.")
  expect(browser.cookies.size).toBe(0)
})

it("sends no code to something that isn't an email address", async () => {
  const answer = await signIn.finish(openBrowser().toPost("/auth/code", { email: "ada" }))

  expect(answer.status).toBe(400)
  expect(await readMessage(answer)).toBe("Enter a valid email address.")
})

it("says when someone without an account needs an invitation", async () => {
  const browser = openBrowser()
  const refusal = () => Response.json({ error: "sign_up_not_allowed", error_description: "…" }, { status: 400 })
  const start = await signIn.finish(browser.toRequest("/auth/github?page=/runs/7"))
  browser.keepCookies(start)
  const state = new URL(readLocation(start)!).searchParams.get("state")!
  vi.spyOn(globalThis, "fetch").mockImplementation(async () => refusal())
  signIn = openSignIn()

  const sent = await signIn.finish(browser.toPost("/auth/code", { email: "grace@contoso.example" }))
  const exchanged = await signIn.finish(browser.toRequest(`/auth/callback?code=abc&state=${state}`))
  const inAddress = await signIn.finish(browser.toRequest("/auth/callback?error=sign_up_not_allowed"))

  expect(sent.status).toBe(403)
  expect(await readMessage(sent)).toBe(
    "There’s no account for this email address. Ask your organization’s admin to invite you."
  )
  expect(readLocation(exchanged)).toBe(`${ADDRESS}/sign-in?problem=no-account&page=%2Fruns%2F7`)
  expect(readLocation(inAddress)).toBe(readLocation(exchanged))
})

it("asks for a code when WorkOS doesn't know yet whose address it is", async () => {
  await workos.close()
  await startWorkos({ users: [{ ...ADA, email_verified: false }] })
  signIn = openSignIn(SECRET, { afterGithub: (page) => page })
  const browser = openBrowser()

  // The stand-in only checks this for a password. So its answer to one becomes the answer to GitHub.
  const waiting = await askWorkos<{
    code: string
    pending_authentication_token: string
    email_verification_id: string
  }>("/user_management/authenticate", {
    client_id: CLIENT,
    client_secret: workos.apiKey,
    grant_type: "password",
    email: ADA.email,
    password: "x"
  })

  expect(waiting.code).toBe("email_verification_required")
  await askWorkos("/_emulate/hooks", {
    method: "POST",
    path: "/user_management/authenticate",
    status: 403,
    body: waiting,
    count: 1
  })

  const { back } = await comeBack(browser, "/runs/7")

  expect(readLocation(back)).toBe(`${ADDRESS}/sign-in?confirm=email&from=github&page=%2Fruns%2F7`)
  expect(await signIn.findSession(browser.toRequest("/runs/7"))).toBeNull()

  const shown = await signIn.finish(browser.toRequest("/auth/email"))

  expect(await shown.json()).toEqual({ email: ADA.email })

  const { code: firstCode } = await askWorkos<{ code: string }>(
    `/user_management/email_verification/${waiting.email_verification_id}`
  )

  const again = await signIn.finish(browser.toPost("/auth/email/code"))

  expect(again.status).toBe(204)

  const { data } = await askWorkos<{ data: { data: { id: string } }[] }>("/events?events=email_verification.created")
  const { code } = await askWorkos<{ code: string }>(`/user_management/email_verification/${data.at(-1)!.data.id}`)
  const late = await signIn.finish(browser.toPost("/auth/email", { code: firstCode }))

  expect(late.status).toBe(400)

  const request = browser.toPost("/auth/email", { code })
  const copy = request.clone()
  const confirmed = await signIn.finish(request)
  browser.keepCookies(confirmed)

  expect(confirmed.status).toBe(204)
  expect(await signIn.findSession(browser.toRequest("/runs/7"))).toMatchObject({ reviewer: { email: ADA.email } })

  const used = await signIn.finish(copy)

  expect(used.status).toBe(401)
  expect(await used.json()).toEqual({ message: "This took too long. Sign in again.", code: "signedOut" })
})

it("lets nobody in whose address WorkOS hasn't checked", async () => {
  vi.spyOn(console, "error").mockReturnValue()
  await workos.close()
  await startWorkos({ users: [{ ...ADA, email_verified: false }] })
  const browser = openBrowser()
  const { back } = await comeBack(browser, "/runs")

  expect(readLocation(back)).toBe(`${ADDRESS}/sign-in?problem=unavailable&page=%2Fruns`)
  expect(browser.cookies.size).toBe(0)
  expect(onSignIn).not.toHaveBeenCalled()
})

it("sends no new code when there is no address to confirm", async () => {
  const browser = openBrowser()

  expect((await signIn.finish(browser.toRequest("/auth/email"))).status).toBe(401)
  expect((await signIn.finish(browser.toPost("/auth/email/code"))).status).toBe(401)
})

it("signs in someone who is in several organizations", async () => {
  await workos.close()
  const memberships = [{ email: ADA.email, role: "member", status: "active" as const }]
  await startWorkos({
    users: [ADA],
    organizations: [
      { id: "org_contoso", name: "Contoso", memberships },
      { id: "org_fabrikam", name: "Fabrikam", memberships }
    ]
  })
  const browser = openBrowser()
  const { back } = await comeBack(browser, "/runs")

  expect(readLocation(back)).toBe(`${ADDRESS}/runs`)
  expect(await signIn.findSession(browser.toRequest("/runs"))).toMatchObject({ reviewer: { email: ADA.email } })
})

/** WorkOS's pass works for five minutes. */
function waitForPassToEnd() {
  vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 6 * 60_000 })
}

it("renews a session, also for requests that left with the old cookie", async () => {
  const browser = openBrowser()
  await comeBack(browser)
  const old = browser.toRequest("/runs")
  waitForPassToEnd()
  const answers = await Promise.all([1, 2, 3].map(() => readSession(old.clone())))
  const later = await readSession(old.clone())

  for (const { reviewer, readHeaders } of [...answers, later]) {
    expect(reviewer.email).toBe(ADA.email)
    expect(readHeaders()).toEqual([["set-cookie", expect.stringContaining("HttpOnly")]])
  }

  browser.keepCookies(new Response(null, { headers: { "set-cookie": later.readHeaders()[0]![1] } }))

  expect((await readSession(browser.toRequest("/runs"), openSignIn())).readHeaders()).toEqual([])
})

it("asks people to sign in again when they have left the organization that they came in with", async () => {
  await workos.close()
  await startWorkos({
    users: [ADA],
    organizations: [{ id: "org_contoso", name: "Contoso", memberships: [{ email: ADA.email, status: "active" }] }]
  })
  const browser = openBrowser()
  await comeBack(browser)

  const { data } = await askWorkos<{ data: { id: string }[] }>(
    "/user_management/organization_memberships?organization_id=org_contoso"
  )

  await fetch(`${workos.url}/user_management/organization_memberships/${data[0]!.id}`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${workos.apiKey}` }
  })
  waitForPassToEnd()

  expect(await signIn.findSession(browser.toRequest("/runs"))).toBeNull()

  await comeBack(browser)

  expect(await signIn.findSession(browser.toRequest("/runs"))).toMatchObject({ reviewer: { email: ADA.email } })
})

it("ends a session when someone signs out, also for a copy of the cookie", async () => {
  const browser = openBrowser()
  await comeBack(browser)
  const copy = browser.toRequest("/runs")
  browser.keepCookies(await signIn.finish(browser.toPost("/auth/sign-out")))

  expect(browser.cookies.size).toBe(0)
  expect(await signIn.findSession(browser.toRequest("/runs"))).toBeNull()

  waitForPassToEnd()

  expect(await signIn.findSession(copy)).toBeNull()
})

it("ends the session even while WorkOS doesn't renew any", async () => {
  const browser = openBrowser()
  await comeBack(browser)
  const copy = browser.toRequest("/runs")
  waitForPassToEnd()
  const hook = { method: "POST", path: "/user_management/authenticate", status: 503, body: { message: "Down" } }
  const { id } = await askWorkos<{ id: string }>("/_emulate/hooks", hook)

  expect((await signIn.finish(browser.toPost("/auth/sign-out"))).status).toBe(204)

  await fetch(`${workos.url}/_emulate/hooks/${id}`, { method: "DELETE" })

  expect(await openSignIn().findSession(copy)).toBeNull()
})

it("doesn't sign people out when WorkOS isn't answering", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined)
  const browser = openBrowser()
  await comeBack(browser)
  waitForPassToEnd()
  const hook = { method: "POST", path: "/user_management/authenticate", status: 503, body: { message: "Down" } }
  await askWorkos("/_emulate/hooks", { ...hook, count: 1 })

  expect(await signIn.findSession(browser.toRequest("/runs"))).toMatchObject({ reviewer: { email: ADA.email } })

  await askWorkos("/_emulate/hooks", hook)

  expect(await openSignIn().findSession(browser.toRequest("/runs"))).toBe("unknown")

  const { back } = await comeBack(openBrowser(), "/runs")

  expect(readLocation(back)).toBe(`${ADDRESS}/sign-in?problem=unavailable&page=%2Fruns`)
})

it("takes no session that it didn't make itself", async () => {
  const browser = openBrowser()
  await comeBack(browser)
  const [name, value] = [...browser.cookies][0]!
  const change = (cookie: string) => new Request(ADDRESS, { headers: { cookie: `${name}=${cookie}` } })

  expect(await signIn.findSession(change(value))).toMatchObject({ reviewer: { email: ADA.email } })
  expect(await signIn.findSession(change(`${value.slice(0, -6)}AAAAAA`))).toBeNull()
  expect(await signIn.findSession(change("made-up"))).toBeNull()
  expect(await openSignIn("another-secret-that-is-just-as-long").findSession(change(value))).toBeNull()
})

it("signs nobody in who didn't start here", async () => {
  const [browser, victim] = [openBrowser(), openBrowser()]
  const start = browser.keepCookies(await signIn.finish(browser.toRequest("/auth/github?page=/runs")))
  const answer = await fetch(readLocation(start)!, { redirect: "manual" })
  const link = readLocation(answer)!
  const back = victim.keepCookies(await signIn.finish(victim.toRequest(link)))

  expect(readLocation(back)).toBe(`${ADDRESS}/sign-in?problem=interrupted&page=%2F`)
  expect(victim.cookies.size).toBe(0)

  const cancelled = await signIn.finish(browser.toRequest("/auth/callback?error=access_denied"))

  expect(readLocation(cancelled)).toBe(`${ADDRESS}/sign-in?problem=interrupted&page=%2Fruns`)
})

it("takes no answer to a question that it didn't ask", async () => {
  const browser = openBrowser()
  const start = browser.keepCookies(await signIn.finish(browser.toRequest("/auth/github?page=/runs")))
  const answer = await fetch(readLocation(start)!, { redirect: "manual" })
  const link = new URL(readLocation(answer)!)
  link.searchParams.set("state", "another-one")
  const back = await signIn.finish(browser.toRequest(link.href))

  expect(readLocation(back)).toBe(`${ADDRESS}/sign-in?problem=interrupted&page=%2Fruns`)
  expect(back.headers.getSetCookie().join()).not.toContain("refracto-session")
})

it.each(["/auth/code", "/auth/session", "/auth/email", "/auth/email/code", "/auth/sign-out"])(
  "lets no other website use %s",
  async (path) => {
    const answer = await signIn.finish(openBrowser().toPost(path, { email: ADA.email }, "https://evil.example"))

    expect(answer.status).toBe(403)
    expect(answer.headers.getSetCookie()).toEqual([])
  }
)

it.each(["https://evil.example", "//evil.example", String.raw`/\evil.example`, "/.//evil.example"])(
  "never leads to %s",
  async (page) => {
    const { back } = await comeBack(openBrowser(), page)

    expect(new URL(readLocation(back)!).origin).toBe(ADDRESS)
  }
)

it("keeps its cookies small enough for every browser", async () => {
  await workos.close()
  const name = "Wolfeschlegelsteinhausenbergerdorff ".repeat(2)
  const email = `${"a".repeat(60)}@${"department.".repeat(8)}example`
  await startWorkos({ users: [{ ...ADA, email, first_name: name, last_name: name }] })
  const browser = openBrowser()
  const { back } = await comeBack(browser)

  expect(Math.max(...back.headers.getSetCookie().map((cookie) => cookie.length))).toBeLessThan(4096)
  expect(browser.cookies.size).toBe(1)
})
