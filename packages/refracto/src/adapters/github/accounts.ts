import { z } from "zod"
import type { HostAccount, HostAccounts } from "../../contracts/hostAccounts.ts"

/** GitHub refuses requests that don't say who is asking, and Cloudflare adds nothing by itself. */
const NAME = "refracto"

const NOT_FOUND = 404
const NOT_VALID = 422
const TIMEOUT_MS = 10_000

/** GitHub's answers when a code or a renewal key has had its time. */
const OUTDATED = new Set(["bad_refresh_token", "bad_verification_code"])

const tokenSchema = z.object({
  access_token: z.string(),
  // GitHub leaves these out for an app whose tokens don't end.
  expires_in: z.number().optional(),
  refresh_token: z.string().optional()
})

const problemSchema = z.object({ error: z.string() })
const userSchema = z.object({ login: z.string() })

type Token = Omit<HostAccount, "name">

export interface GithubAccountsOptions {
  /** From a GitHub App. Its tokens only reach the repositories where the app is installed. */
  clientId: string
  clientSecret: string
  url?: string
  apiUrl?: string
}

/** Connects GitHub accounts through a GitHub App. */
export function githubAccounts({
  clientId,
  clientSecret,
  url = "https://github.com",
  apiUrl = "https://api.github.com"
}: GithubAccountsOptions): HostAccounts {
  /** Returns null when GitHub doesn't take the code or the key any more. */
  async function askForToken(fields: Readonly<Record<string, string>>): Promise<Token | null> {
    const response = await fetch(`${url}/login/oauth/access_token`, {
      method: "POST",
      headers: { accept: "application/json", "user-agent": NAME },
      body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...fields }),
      signal: AbortSignal.timeout(TIMEOUT_MS)
    })

    const body = await response.json().catch(() => null)
    const token = tokenSchema.safeParse(body).data

    if (!token) {
      const problem = problemSchema.safeParse(body).data?.error ?? `status ${response.status}`

      if (OUTDATED.has(problem)) {
        return null
      }

      throw new Error(`GitHub didn’t give a token (${problem}).`)
    }

    return {
      token: token.access_token,
      expiresAt: token.expires_in === undefined ? null : Date.now() + token.expires_in * 1000,
      renewalKey: token.refresh_token ?? null
    }
  }

  const send = (path: string, authorization: string, init: RequestInit = {}) =>
    fetch(`${apiUrl}/${path}`, {
      ...init,
      headers: {
        accept: "application/vnd.github+json",
        authorization,
        "user-agent": NAME,
        "x-github-api-version": "2022-11-28"
      },
      signal: AbortSignal.timeout(TIMEOUT_MS)
    })

  return {
    name: "GitHub",
    async findStartPage({ returnAddress, state, codeVerifier, choosesAccount }) {
      const page = new URL(`${url}/login/oauth/authorize`)

      page.search = new URLSearchParams({
        client_id: clientId,
        redirect_uri: returnAddress,
        state,
        code_challenge: await hash(codeVerifier),
        code_challenge_method: "S256",
        ...(choosesAccount && { prompt: "select_account" })
      }).toString()

      return page.href
    },
    async connect(code, { returnAddress, codeVerifier }) {
      const token = await askForToken({ code, redirect_uri: returnAddress, code_verifier: codeVerifier })

      if (!token) {
        return null
      }

      const response = await send("user", `Bearer ${token.token}`)

      if (!response.ok) {
        throw new Error(`GitHub didn’t say whose account this is (status ${response.status}).`)
      }

      return { name: userSchema.parse(await response.json()).login, ...token }
    },
    async renew({ name, renewalKey }) {
      const token = renewalKey && (await askForToken({ grant_type: "refresh_token", refresh_token: renewalKey }))

      return token ? { name, ...token } : null
    },
    async disconnect(token) {
      const itself = Buffer.from(`${clientId}:${clientSecret}`).toString("base64")

      const response = await send(`applications/${clientId}/grant`, `Basic ${itself}`, {
        method: "DELETE",
        body: JSON.stringify({ access_token: token })
      })

      // GitHub says these when the person has already taken it back there.
      if (!response.ok && response.status !== NOT_FOUND && response.status !== NOT_VALID) {
        throw new Error(`GitHub didn’t disconnect the account (status ${response.status}).`)
      }
    }
  }
}

async function hash(text: string): Promise<string> {
  return Buffer.from(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))).toString("base64url")
}
