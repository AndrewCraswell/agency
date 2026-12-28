import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test"
import { openBrowser as openBrowserAt } from "./fixtures/openBrowser.ts"
import { githubSignIn } from "./githubSignIn.ts"

const ADDRESS = "https://refracto.example.com"

const signIn = githubSignIn({
  address: ADDRESS,
  clientId: "client",
  clientSecret: "secret",
  secret: "a-long-secret-that-only-this-test-knows"
})

beforeEach(() => {
  vi.stubGlobal("fetch", answerAsGithub)
})

afterEach(() => vi.unstubAllGlobals())

/** Stands in for GitHub: swaps the code for a token, and says whose token it is. */
async function answerAsGithub(input: Request | URL | string): Promise<Response> {
  const url = input instanceof Request ? input.url : String(input)

  if (url === "https://github.com/login/oauth/access_token") {
    return Response.json({ access_token: "token-of-ada", token_type: "bearer", scope: "", expires_in: 28_800 })
  }

  if (url === "https://api.github.com/user") {
    return Response.json({ id: 7, login: "ada", name: "Ada Kowalski", email: "ada@example.com", avatar_url: "" })
  }

  if (url === "https://api.github.com/user/emails") {
    return Response.json([{ email: "ada@example.com", primary: true, verified: true, visibility: "public" }])
  }

  throw new Error(`Nothing should ask for ${url}.`)
}

const openBrowser = () => openBrowserAt(ADDRESS)

it("sends people to GitHub, and remembers them when they come back", async () => {
  const { keepCookies, toRequest } = openBrowser()

  expect(await signIn.findSession(toRequest("/runs/7"))).toBeNull()

  const start = keepCookies(await signIn.start(toRequest("/runs/7")))
  const github = new URL(start.headers.get("location")!)

  expect(start.status).toBe(302)
  expect(github.origin + github.pathname).toBe("https://github.com/login/oauth/authorize")
  expect(github.searchParams.get("redirect_uri")).toBe(`${ADDRESS}/auth/callback/github`)

  const state = encodeURIComponent(github.searchParams.get("state")!)
  const back = keepCookies(await signIn.finish(toRequest(`/auth/callback/github?code=one-time&state=${state}`)))

  expect(new URL(back.headers.get("location")!, ADDRESS).pathname).toBe("/runs/7")

  const session = await signIn.findSession(toRequest("/runs/7"))

  if (!session || session === "unknown") {
    throw new Error("Expected someone who is signed in.")
  }

  expect(session.reviewer).toMatchObject({ id: expect.any(String), name: "Ada Kowalski", email: "ada@example.com" })
  expect(await session.reviewer.accounts.get("github.com")?.findToken()).toBe("token-of-ada")
  expect(session.readHeaders()).toEqual([])
})

it("doesn't sign anyone in who didn't start here", async () => {
  const { keepCookies, toRequest } = openBrowser()
  const back = keepCookies(await signIn.finish(toRequest("/auth/callback/github?code=one-time&state=made-up")))

  expect(await signIn.findSession(toRequest("/runs"))).toBeNull()
  expect(await readProblem(back)).toContain("<h1>You’re not signed in yet</h1>")
})

/** Follows the way to the page that explains what went wrong. */
async function readProblem(back: Response): Promise<string> {
  return (await signIn.finish(openBrowser().toRequest(back.headers.get("location")!))).text()
}

/** Signs in up to the moment that someone comes back from GitHub. */
async function comeBack(page: string, answer = "code=one-time") {
  const browser = openBrowser()
  const start = browser.keepCookies(await signIn.start(browser.toRequest(page)))
  const state = encodeURIComponent(new URL(start.headers.get("location")!).searchParams.get("state")!)
  const back = await signIn.finish(browser.toRequest(`/auth/callback/github?${answer}&state=${state}`))

  return { ...browser, back: browser.keepCookies(back) }
}

it("leads from the button on the page for signing in to GitHub, and then to the page in the address", async () => {
  const signInFrom = async (page: string) => {
    const { toRequest, keepCookies } = openBrowser()
    const request = toRequest(`/auth/github?page=${encodeURIComponent(page)}`)
    const start = keepCookies(await signIn.finish(request))
    const github = new URL(start.headers.get("location")!)
    const state = encodeURIComponent(github.searchParams.get("state")!)
    const back = await signIn.finish(toRequest(`/auth/callback/github?code=one-time&state=${state}`))

    expect(github.origin).toBe("https://github.com")

    return new URL(back.headers.get("location")!, ADDRESS).href
  }

  expect(await signInFrom("/runs/7?view=split")).toBe(`${ADDRESS}/runs/7?view=split`)
  expect(await signInFrom("https://evil.example/runs")).toBe(`${ADDRESS}/`)
})

it("signs people out", async () => {
  const { toRequest, toPost, keepCookies } = await comeBack("/runs/7")

  expect(await signIn.findSession(toRequest("/runs/7"))).not.toBeNull()

  const answer = keepCookies(await signIn.finish(toPost("/auth/sign-out")))

  expect(answer.ok).toBe(true)
  expect(await signIn.findSession(toRequest("/runs/7"))).toBeNull()
  // GitHub's key is in a cookie of its own.
  expect(toRequest("/runs/7").headers.get("cookie")).toBe("")
})

it("explains when GitHub doesn't answer, and leads back to the same page", async () => {
  vi.stubGlobal("fetch", async () => new Response("Too many requests", { status: 429 }))
  const { back, toRequest } = await comeBack("/runs/7?view=split&zoom=2")
  const problem = await readProblem(back)

  expect(await signIn.findSession(toRequest("/runs/7"))).toBeNull()
  expect(problem).toContain("<h1>GitHub isn’t answering</h1>")
  expect(problem).toContain('<a href="https://refracto.example.com/runs/7?view=split&amp;zoom=2">Try again</a>')
})

it("explains when someone cancels on GitHub", async () => {
  const { back } = await comeBack("/runs/7", "error=access_denied")

  expect(await readProblem(back)).toContain("<h1>You’re not signed in yet</h1>")
})

it.each(["https://evil.example", "//evil.example", String.raw`/\evil.example`, "javascript:alert(1)"])(
  "never leads from the problem page to %s",
  async (page) => {
    const url = `${ADDRESS}/auth/problem?error=invalid_code&page=${encodeURIComponent(page)}`

    expect(await (await signIn.finish(new Request(url))).text()).toContain(`<a href="${ADDRESS}">Try again</a>`)
  }
)

it.each(["/.//evil.example", "//evil.example"])("stays on the dashboard when a link asks for %s", async (page) => {
  const problem = await signIn.finish(new Request(`${ADDRESS}/auth/problem?page=${encodeURIComponent(page)}`))
  const [, tryAgain = ""] = /<a href="([^"]*)"/.exec(await problem.text()) ?? []

  expect(new URL(tryAgain, ADDRESS).origin).toBe(ADDRESS)

  const { back } = await comeBack(`${ADDRESS}${page}`)

  expect(new URL(back.headers.get("location")!, ADDRESS).origin).toBe(ADDRESS)
})

it("shows nothing on the problem page that a link could add", async () => {
  const page = encodeURIComponent('/runs?"><script>alert(1)</script>')
  const response = await signIn.finish(new Request(`${ADDRESS}/auth/problem?error=<b>&page=${page}`))

  expect(await response.text()).not.toMatch(/<script|<b>/)
  expect(response.headers.get("content-security-policy")).toContain("default-src 'none'")
})

it("has no accounts to connect, because everyone signs in with theirs", async () => {
  expect((await signIn.finish(openBrowser().toRequest("/auth/account"))).status).toBe(404)
})
