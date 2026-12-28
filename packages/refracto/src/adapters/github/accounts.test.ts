import { createHash } from "node:crypto"
import { text } from "node:stream/consumers"
import { expect, it } from "vite-plus/test"
import { startHost } from "../../fixtures/startHost.ts"
import { githubAccounts } from "./accounts.ts"

const EIGHT_HOURS = 28_800
const RETURN = "https://refracto.example.com/auth/connections/github.com/callback"
const ATTEMPT = { returnAddress: RETURN, codeVerifier: "only-this-browser-knows" }
const ITSELF = `Basic ${Buffer.from("client:client-secret").toString("base64")}`

interface Trouble {
  status: number
  /** The problem that GitHub names, with the status of a success. */
  error: string
}

/** Stands in for GitHub and Ada's account. Each code and each renewal key works once, and a new token ends the old one. */
async function openGithub({ tokensEnd = true } = {}) {
  const trouble: Trouble = { status: 0, error: "" }
  let round = 1
  let isConnected = true

  const url = await startHost(async (request) => {
    const body = await text(request)
    const answer = <Body>(status: number, content: Body) => ({ status, body: JSON.stringify(content) })

    if (!request.headers["user-agent"]?.includes("refracto")) {
      return answer(403, { message: "Request forbidden by administrative rules." })
    }

    if (trouble.status) {
      return answer(trouble.status, { message: "Try again later" })
    }

    if (request.url === "/login/oauth/access_token") {
      const fields = new URLSearchParams(body)
      const isOurs = fields.get("client_id") === "client" && fields.get("client_secret") === "client-secret"

      const isFirst =
        fields.get("code") === `code-${round}` &&
        fields.get("code_verifier") === ATTEMPT.codeVerifier &&
        fields.get("redirect_uri") === RETURN

      const isNext = fields.get("grant_type") === "refresh_token" && fields.get("refresh_token") === `next-${round}`

      if (trouble.error || !isOurs) {
        return answer(200, { error: trouble.error || "incorrect_client_credentials" })
      }

      if (!isFirst && !isNext) {
        return answer(200, { error: fields.has("code") ? "bad_verification_code" : "bad_refresh_token" })
      }

      round += 1

      return answer(200, {
        access_token: `token-${round}`,
        token_type: "bearer",
        scope: "",
        ...(tokensEnd && { expires_in: EIGHT_HOURS, refresh_token: `next-${round}` })
      })
    }

    if (request.url === "/user" && request.headers.authorization === `Bearer token-${round}`) {
      return answer(200, { login: "ada", id: 7 })
    }

    if (request.method === "DELETE" && request.url === "/applications/client/grant") {
      const wasConnected = isConnected && JSON.parse(body).access_token === `token-${round}`
      isConnected = false

      return answer(request.headers.authorization === ITSELF && wasConnected ? 204 : 422, {})
    }

    return answer(404, { message: "Not Found" })
  })

  const address = url.slice(0, -1)

  return {
    trouble,
    isConnected: () => isConnected,
    accounts: githubAccounts({ clientId: "client", clientSecret: "client-secret", url: address, apiUrl: address })
  }
}

it("sends someone to GitHub with a proof that only this browser can finish it", async () => {
  const accounts = githubAccounts({ clientId: "client", clientSecret: "client-secret" })
  const page = new URL(await accounts.findStartPage({ ...ATTEMPT, state: "a state", choosesAccount: false }))

  expect(page.origin + page.pathname).toBe("https://github.com/login/oauth/authorize")
  expect(Object.fromEntries(page.searchParams)).toEqual({
    client_id: "client",
    redirect_uri: RETURN,
    state: "a state",
    code_challenge: createHash("sha256").update(ATTEMPT.codeVerifier).digest("base64url"),
    code_challenge_method: "S256"
  })
})

it("lets someone choose another account than the one that is signed in on GitHub", async () => {
  const accounts = githubAccounts({ clientId: "client", clientSecret: "client-secret" })
  const page = new URL(await accounts.findStartPage({ ...ATTEMPT, state: "a state", choosesAccount: true }))

  expect(page.searchParams.get("prompt")).toBe("select_account")
})

it("connects an account, and renews its token as often as needed", async () => {
  const { accounts } = await openGithub()
  const startedAt = Date.now()
  const first = await accounts.connect("code-1", ATTEMPT)

  expect(first).toMatchObject({ name: "ada", token: "token-2", renewalKey: "next-2" })
  expect(first!.expiresAt! - startedAt).toBeGreaterThanOrEqual(EIGHT_HOURS * 1000)

  const second = await accounts.renew(first!)

  expect(second).toMatchObject({ name: "ada", token: "token-3", renewalKey: "next-3" })
  expect(await accounts.renew(second!)).toMatchObject({ token: "token-4" })
})

it("asks for a new connection when a code or a key was used before", async () => {
  const { accounts } = await openGithub()
  const first = await accounts.connect("code-1", ATTEMPT)
  await accounts.renew(first!)

  expect(await accounts.connect("code-1", ATTEMPT)).toBeNull()
  expect(await accounts.renew(first!)).toBeNull()
})

it("doesn't connect an account for another browser", async () => {
  const { accounts } = await openGithub()

  expect(await accounts.connect("code-1", { ...ATTEMPT, codeVerifier: "another-browser" })).toBeNull()
})

it("works with an app whose tokens don't end", async () => {
  const { accounts } = await openGithub({ tokensEnd: false })
  const account = await accounts.connect("code-1", ATTEMPT)

  expect(account).toEqual({ name: "ada", token: "token-2", expiresAt: null, renewalKey: null })
  expect(await accounts.renew(account!)).toBeNull()
})

it("rejects when GitHub isn't answering, so nobody loses their connection over it", async () => {
  const { accounts, trouble } = await openGithub()
  const account = await accounts.connect("code-1", ATTEMPT)
  trouble.status = 503

  await expect(accounts.connect("code-2", ATTEMPT)).rejects.toThrow("status 503")
  await expect(accounts.renew(account!)).rejects.toThrow("status 503")
  await expect(accounts.disconnect("token-2")).rejects.toThrow("status 503")

  trouble.status = 0
  expect(await accounts.renew(account!)).toMatchObject({ token: "token-3" })
})

it("rejects when the app itself is set up wrong", async () => {
  const { accounts, trouble } = await openGithub()
  trouble.error = "incorrect_client_credentials"

  await expect(accounts.connect("code-1", ATTEMPT)).rejects.toThrow("incorrect_client_credentials")
})

it("disconnects an account, also when the person already did it on GitHub", async () => {
  const { accounts, isConnected } = await openGithub()
  await accounts.connect("code-1", ATTEMPT)
  await accounts.disconnect("token-2")

  expect(isConnected()).toBe(false)
  await expect(accounts.disconnect("token-2")).resolves.toBeUndefined()
})
