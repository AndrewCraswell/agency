import { betterAuth } from "better-auth"
import type { SignIn } from "./dashboard.ts"

/** GitHub's tokens stop working after eight hours, so people sign in again before that. GitHub rarely asks anything. */
const SESSION_SECONDS = 7.5 * 60 * 60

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
    account: { storeStateStrategy: "cookie", storeAccountCookie: true }
  })

  return {
    async start({ headers, url }) {
      const { pathname, search } = new URL(url)
      const answer = await auth.api.signInSocial({
        body: { provider: "github", callbackURL: `${pathname}${search}` },
        headers,
        returnHeaders: true
      })
      const next = new Headers(answer.headers)
      next.set("location", answer.response.url!)

      return new Response(null, { status: 302, headers: next })
    },
    finish: (request) => auth.handler(request),
    async findReviewer({ headers }) {
      const session = await auth.api.getSession({ headers })

      if (!session) {
        return null
      }

      const { accessToken } = await auth.api.getAccessToken({ body: { useAccountCookie: true }, headers })

      return { name: session.user.name, email: session.user.email, token: accessToken }
    }
  }
}
