import { betterAuth } from "better-auth"
import { refuse } from "./sameSite.ts"
import type { SignIn } from "./signIn.ts"
import { findPage, signInProblem } from "./signInProblem.ts"

/** GitHub's tokens stop working after eight hours, so people sign in again before that. GitHub rarely asks anything. */
const SESSION_SECONDS = 7.5 * 60 * 60
const PROBLEM = "/auth/problem"

/** The button on the app's page for signing in leads here. */
const GITHUB = "/auth/github"

/** The app asks here which accounts someone has connected. */
const ACCOUNT = "/auth/account"

export interface GithubSignInOptions {
  /** The dashboard's own address, such as `https://refracto.example.com`. */
  address: string
  /** From a GitHub App that can read and write the repository's contents, and read email addresses. */
  clientId: string
  clientSecret: string
  /** Any long random text. It encrypts the cookies. */
  secret: string
}

/** Signs people in with GitHub. Their session is an encrypted cookie, so there is no database. */
export function githubSignIn({ address, clientId, clientSecret, secret }: GithubSignInOptions): SignIn {
  const auth = betterAuth({
    baseURL: address,
    basePath: "/auth",
    secret,
    socialProviders: { github: { clientId, clientSecret } },
    session: { cookieCache: { enabled: true, maxAge: SESSION_SECONDS, strategy: "jwe" } },
    account: { storeStateStrategy: "cookie", storeAccountCookie: true },
    onAPIError: { errorURL: `${address}${PROBLEM}` }
  })

  /** Sends someone to GitHub, and from there to a page of the dashboard. */
  async function leave(headers: Headers, page: string): Promise<Response> {
    const answer = await auth.api.signInSocial({
      body: {
        provider: "github",
        callbackURL: page,
        errorCallbackURL: `${PROBLEM}?page=${encodeURIComponent(page)}`
      },
      headers,
      returnHeaders: true
    })

    const next = new Headers(answer.headers)
    next.set("location", answer.response.url!)

    return new Response(null, { status: 302, headers: next })
  }

  return {
    ways: ["github"],
    async start({ headers, url }) {
      const { pathname, search } = new URL(url)

      // With the dashboard's address, because a browser takes a path that starts with two slashes for another website.
      return leave(headers, `${address}${pathname}${search}`)
    },
    async finish(request) {
      const url = new URL(request.url)

      if (url.pathname === GITHUB && request.method === "GET") {
        return leave(request.headers, findPage(url.searchParams.get("page"), address))
      }

      if (url.pathname === ACCOUNT) {
        return refuse(404, "People sign in with GitHub here, so there are no accounts to connect.")
      }

      return url.pathname === PROBLEM ? signInProblem(url) : auth.handler(request)
    },
    async findSession({ headers }) {
      const session = await auth.api.getSession({ headers })

      if (!session) {
        return null
      }

      const { accessToken } = await auth.api.getAccessToken({ body: { useAccountCookie: true }, headers })

      return {
        reviewer: {
          id: session.user.id,
          name: session.user.name,
          email: session.user.email,
          accounts: new Map([["github.com", { name: session.user.name, findToken: async () => accessToken }]])
        },
        readHeaders: () => []
      }
    }
  }
}
