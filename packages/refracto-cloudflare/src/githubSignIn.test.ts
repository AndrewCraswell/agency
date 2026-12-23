import { afterEach, beforeEach, expect, it, vi } from "vitest"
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

/** Keeps cookies between requests, as a browser does. */
function openBrowser() {
  const cookies = new Map<string, string>()
  const toRequest = (path: string) =>
    new Request(new URL(path, ADDRESS), {
      headers: { cookie: [...cookies].map(([name, value]) => `${name}=${value}`).join("; ") }
    })

  return {
    toRequest,
    keepCookies(response: Response) {
      for (const cookie of response.headers.getSetCookie()) {
        const [pair = ""] = cookie.split(";")
        const [name = "", ...value] = pair.split("=")

        if (/max-age=0/i.test(cookie)) {
          cookies.delete(name)
        } else {
          cookies.set(name, value.join("="))
        }
      }

      return response
    }
  }
}

it("sends people to GitHub, and remembers them when they come back", async () => {
  const { keepCookies, toRequest } = openBrowser()

  expect(await signIn.findReviewer(toRequest("/runs/7"))).toBeNull()

  const start = keepCookies(await signIn.start(toRequest("/runs/7")))
  const github = new URL(start.headers.get("location")!)

  expect(start.status).toBe(302)
  expect(github.origin + github.pathname).toBe("https://github.com/login/oauth/authorize")
  expect(github.searchParams.get("redirect_uri")).toBe(`${ADDRESS}/auth/callback/github`)

  const state = encodeURIComponent(github.searchParams.get("state")!)
  const back = keepCookies(await signIn.finish(toRequest(`/auth/callback/github?code=one-time&state=${state}`)))

  expect(new URL(back.headers.get("location")!, ADDRESS).pathname).toBe("/runs/7")
  expect(await signIn.findReviewer(toRequest("/runs/7"))).toEqual({
    name: "Ada Kowalski",
    email: "ada@example.com",
    token: "token-of-ada"
  })
})

it("doesn't sign anyone in who didn't start here", async () => {
  const { keepCookies, toRequest } = openBrowser()
  keepCookies(await signIn.finish(toRequest("/auth/callback/github?code=one-time&state=made-up")))

  expect(await signIn.findReviewer(toRequest("/runs"))).toBeNull()
})
