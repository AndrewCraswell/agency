import {
  AuthenticationException,
  GenericServerException,
  NotFoundException,
  OauthException,
  RateLimitExceededException,
  UnprocessableEntityException,
  type WorkOS,
  type AuthenticationResponse,
  type User
} from "@workos-inc/node"
import { attempted } from "./attempted.ts"
import { readCookie, writeCookie } from "./cookies.ts"
import { letInvitedSignIn, readInvitationToken } from "./invitationLink.ts"
import { nameOf } from "./personName.ts"
import { isSameSite, refuse } from "./sameSite.ts"
import { NOT_WORKING, SIGN_IN_PAGE, type SignIn } from "./signIn.ts"
import { findPage } from "./signInProblem.ts"

// A browser only keeps a cookie with `__Host-` if this very host set it, so a site next to it can't slip one in.
const SESSION = "__Host-refracto-session"
const ATTEMPT = "__Host-refracto-attempt"

/** The browser forgets the session after this long without a visit. WorkOS decides when it really ends. */
const SESSION_SECONDS = 30 * 24 * 60 * 60

/** As long as WorkOS's codes work. */
const ATTEMPT_SECONDS = 10 * 60

const GITHUB = "GitHubOAuth"

const PROVIDERS = new Map([
  ["/auth/github", GITHUB],
  ["/auth/google", "GoogleOAuth"]
])

/** When many pictures load with a session that has run out, WorkOS asks some of the requests to wait a moment. */
const RENEWAL_WAITS_MS = [0, 300, 900]
const MOST_RENEWALS = 500

const LEFT_ORGANIZATION = new Set(["organization_membership_not_found", "organization_not_found"])

/** What comes next: 400 is another try, 410 a new code, 401 signing in from the start, and with 403 no code will help. */
interface Problem {
  status: 400 | 401 | 403 | 410
  message: string
}

const WRONG_CODE: Problem = { status: 400, message: "This code isn’t right. Check the email." }

/** WorkOS says this when only people who were invited may make an account. */
const SIGN_UP_NOT_ALLOWED = "sign_up_not_allowed"

const NO_ACCOUNT: Problem = {
  status: 403,
  message: "There’s no account for this email address. Ask your organization’s admin to invite you."
}

const TOOK_TOO_LONG: Problem = { status: 401, message: "This took too long. Sign in again." }

/** What WorkOS says about a code that it doesn't take. */
const CODE_PROBLEMS = new Map<string, Problem>([
  ["invalid_one_time_code", WRONG_CODE],
  ["one_time_code_expired", { status: 410, message: "This code has expired. Get a new one." }],
  ["one_time_code_previously_used", { status: 410, message: "This code was already used. Get a new one." }],
  [
    "one_time_code_too_many_attempts",
    { status: 410, message: "That was the wrong code too many times. Get a new one." }
  ],
  // The code was right, but the organization's address only works with the organization's own sign-in.
  ["sso_required", { status: 403, message: "Your organization has its own sign-in, and Refracto can’t open it yet." }]
])

export interface WorkosSignInOptions {
  /** The dashboard's own address, such as `https://refracto.example.com`. */
  address: string
  workos: Pick<WorkOS, "userManagement">
  /** Any random text with at least 32 characters. It encrypts the cookies. */
  secret: string
  /** Hears who has just signed in, with the name that they have now. */
  onSignIn?(this: void, person: { id: string; name: string; email: string }): Promise<void>
  /** Where someone who signed in with GitHub goes first, on their way to `page`. */
  afterGithub?(this: void, page: string): string
}

interface OpenSession {
  user: User
  renewedCookie: string | null
}

/**
 * Signs people in with GitHub, Google, or a code by email. WorkOS knows the people, and the app shows the pages. The session
 * is an encrypted cookie. It holds a pass that works for a few minutes, and a key to ask WorkOS for the next one.
 */
export function workosSignIn({ address, workos, secret, onSignIn, afterGithub }: WorkosSignInOptions): SignIn {
  const { userManagement: users } = workos
  const session = { sealSession: true, cookiePassword: secret }
  /** Requests that left with the old cookie can use what an earlier one got. */
  const renewals = new Map<string, string>()

  /** Someone who was invited may not have an account, and WorkOS can be set to let nobody else make one. */
  async function letIn(page: string): Promise<void> {
    const token = readInvitationToken(new URL(page))

    if (token) {
      // Most people can sign in without this. The page after it says what is wrong with the invitation.
      await letInvitedSignIn(workos, token).catch(report)
    }
  }

  async function leave(provider: string, page: string): Promise<Response> {
    await letIn(page)

    const { url, state, codeVerifier } = await users.getAuthorizationUrlWithPKCE({
      provider,
      redirectUri: `${address}/auth/callback`
    })

    return redirect(url, [writeAttempt({ page, provider, state, codeVerifier })])
  }

  async function comeBack(request: Request, { searchParams }: URL): Promise<Response> {
    const attempt = readAttempt(request)
    const page = findPage(attempt.get("page"), address)
    const code = searchParams.get("code")
    const codeVerifier = attempt.get("codeVerifier")
    const goFirst = attempt.get("provider") === GITHUB ? afterGithub : undefined

    if (searchParams.get("error") === SIGN_UP_NOT_ALLOWED) {
      return redirect(signInPage(page, { problem: "no-account" }), [forget(ATTEMPT)])
    }

    if (!code || !codeVerifier || searchParams.get("state") !== attempt.get("state")) {
      return redirect(signInPage(page, { problem: "interrupted" }), [forget(ATTEMPT)])
    }

    const answer = await attempted(
      enter(() => users.authenticateWithCode({ ...describe(request), session, code, codeVerifier }))
    )

    if (!(answer instanceof Error)) {
      return redirect(goFirst?.(page) ?? page, [keepSession(answer), forget(ATTEMPT)])
    }

    if (answer instanceof AuthenticationException && answer.code === "email_verification_required") {
      return askToConfirm(page, answer, goFirst !== undefined)
    }

    if (needsInvitation(answer)) {
      return redirect(signInPage(page, { problem: "no-account" }), [forget(ATTEMPT)])
    }

    // The way back took too long, or someone used it twice.
    if (answer instanceof OauthException && answer.error === "invalid_grant") {
      return redirect(signInPage(page, { problem: "interrupted" }), [forget(ATTEMPT)])
    }

    report(answer)

    return redirect(signInPage(page, { problem: "unavailable" }), [forget(ATTEMPT)])
  }

  /** WorkOS has just sent a code to the address that GitHub or Google named. */
  async function askToConfirm(
    page: string,
    { rawData }: AuthenticationException,
    isFromGithub: boolean
  ): Promise<Response> {
    const verification = await attempted(users.getEmailVerification(String(rawData.email_verification_id)))

    if (verification instanceof Error) {
      report(verification)

      return redirect(signInPage(page, { problem: "unavailable" }), [forget(ATTEMPT)])
    }

    const { email, userId } = verification
    const pendingToken = rawData.pending_authentication_token ?? ""

    const details = { confirm: "email", ...(isFromGithub && { from: "github" }) }

    return redirect(signInPage(page, details), [writeAttempt({ page, pendingToken, email, userId })])
  }

  async function enter(authenticate: () => Promise<AuthenticationResponse>): Promise<AuthenticationResponse> {
    const answer = checkEmail(await chooseOrganization(authenticate))
    await onSignIn?.({ id: answer.user.id, name: nameOf(answer.user), email: answer.user.email }).catch(report)

    return answer
  }

  /** Someone in several organizations has to choose one here. Refracto shows all of them together, so any one will do. */
  async function chooseOrganization(
    authenticate: () => Promise<AuthenticationResponse>
  ): Promise<AuthenticationResponse> {
    const answer = await attempted(authenticate())

    if (!(answer instanceof Error)) {
      return answer
    }

    const { organizations, pendingToken } =
      answer instanceof AuthenticationException
        ? { organizations: answer.rawData.organizations, pendingToken: answer.pendingAuthenticationToken }
        : {}

    if (!organizations?.[0] || !pendingToken) {
      throw answer
    }

    return users.authenticateWithOrganizationSelection({
      session,
      organizationId: organizations[0].id,
      pendingAuthenticationToken: pendingToken
    })
  }

  async function sendCode(request: Request): Promise<Response> {
    const { email = "", page = null } = await readBody(request)
    await letIn(findPage(page, address))

    const answer = await attempted(users.createMagicAuth({ ...describe(request), email }))

    if (answer instanceof Error && needsInvitation(answer)) {
      return refuse(NO_ACCOUNT.status, NO_ACCOUNT.message)
    }

    if (answer instanceof Error) {
      return isRefused(answer) ? refuse(400, "Enter a valid email address.") : explain(answer)
    }

    // What WorkOS answers contains the code. Only the email may tell it.
    return done()
  }

  async function enterWithCode(request: Request): Promise<Response> {
    const { email = "", code = "" } = await readBody(request)

    // WorkOS also refuses an address that it doesn't know. Saying so would tell strangers who has an account.
    return takeCode(() => users.authenticateWithMagicAuth({ ...describe(request), session, email, code }), WRONG_CODE)
  }

  /** The last step for a new account from GitHub or Google, when WorkOS wants to see that the address is theirs. */
  async function confirmEmail(request: Request): Promise<Response> {
    const { code = "" } = await readBody(request)
    const pendingAuthenticationToken = readAttempt(request).get("pendingToken")

    if (!pendingAuthenticationToken) {
      return refuse(TOOK_TOO_LONG.status, TOOK_TOO_LONG.message)
    }

    return takeCode(
      () =>
        users.authenticateWithEmailVerification({ ...describe(request), session, pendingAuthenticationToken, code }),
      TOOK_TOO_LONG
    )
  }

  /** The page shows where the code went. The address isn't in the page's own address, because that ends up in logs. */
  function showEmail(request: Request): Response {
    const email = readAttempt(request).get("email")

    return email ? withCookies(Response.json({ email }), []) : refuse(TOOK_TOO_LONG.status, TOOK_TOO_LONG.message)
  }

  async function sendConfirmation(request: Request): Promise<Response> {
    const userId = readAttempt(request).get("userId")

    if (!userId) {
      return refuse(TOOK_TOO_LONG.status, TOOK_TOO_LONG.message)
    }

    const answer = await attempted(users.sendVerificationEmail({ userId }))

    if (answer instanceof Error) {
      return isRefused(answer) ? refuse(TOOK_TOO_LONG.status, TOOK_TOO_LONG.message) : explain(answer)
    }

    return done()
  }

  async function takeCode(authenticate: () => Promise<AuthenticationResponse>, otherwise: Problem): Promise<Response> {
    const answer = await attempted(enter(authenticate))

    if (!(answer instanceof Error)) {
      return done([keepSession(answer), forget(ATTEMPT)])
    }

    const code = answer instanceof GenericServerException ? answer.code : undefined
    const problem = CODE_PROBLEMS.get(code ?? "") ?? (isRefused(answer) ? otherwise : null)

    return problem ? refuse(problem.status, problem.message) : explain(answer)
  }

  async function signOut(request: Request): Promise<Response> {
    const sessionId = await findSessionId(request)

    if (sessionId) {
      // Without this, a copy of the cookie would still work. The browser forgets it either way.
      await users.revokeSession({ sessionId }).catch(report)
    }

    return done([forget(SESSION)])
  }

  /** The ID stays the same when a session is renewed. So signing out doesn't have to renew it first, which can fail. */
  async function findSessionId(request: Request): Promise<string | null> {
    const saved = users.loadSealedSession({ sessionData: readCookie(request, SESSION) ?? "", cookiePassword: secret })
    const signOutUrl = await saved.getLogoutUrl().catch(() => null)

    return signOutUrl && new URL(signOutUrl).searchParams.get("session_id")
  }

  async function openSession(request: Request): Promise<OpenSession | "unknown" | null> {
    const cookie = readCookie(request, SESSION)

    // A damaged cookie stays damaged, so trying again later wouldn't help. The person signs in again instead.
    if (!cookie || !(await isReadable(cookie))) {
      return null
    }

    const open = await attempted(renewIfNeeded(cookie))

    if (!(open instanceof Error)) {
      return open
    }

    // WorkOS doesn't renew the session of someone who has left the organization that it was for. They can sign in again.
    if (open instanceof OauthException && LEFT_ORGANIZATION.has(open.error ?? "")) {
      return null
    }

    report(open)

    return "unknown"
  }

  async function renewIfNeeded(cookie: string): Promise<OpenSession | "unknown" | null> {
    for (const wait of RENEWAL_WAITS_MS) {
      await new Promise((resolve) => setTimeout(resolve, wait))
      const sessionData = renewals.get(cookie) ?? cookie
      const saved = users.loadSealedSession({ sessionData, cookiePassword: secret })
      const current = await saved.authenticate()

      if (current.authenticated) {
        const renewedCookie = sessionData === cookie ? null : writeSession(sessionData)

        return { user: current.user, renewedCookie }
      }

      const next = await saved.refresh()

      if (next.authenticated) {
        remember(cookie, next.sealedSession!)

        return { user: next.user!, renewedCookie: writeSession(next.sealedSession!) }
      }

      if (!next.retryable) {
        return null
      }
    }

    return "unknown"
  }

  const isReadable = (sessionData: string) =>
    users.getSessionFromCookie({ sessionData, cookiePassword: secret }).then(Boolean, () => false)

  function remember(cookie: string, sessionData: string) {
    const [oldest] = renewals.keys()

    if (renewals.size >= MOST_RENEWALS && oldest) {
      renewals.delete(oldest)
    }

    renewals.set(cookie, sessionData)
  }

  /** The app's page for signing in. It leads back to the page that someone asked for. */
  function signInPage(page: string, details: Readonly<Record<string, string>> = {}): string {
    const { pathname, search } = new URL(page)

    return `${address}${SIGN_IN_PAGE}?${new URLSearchParams({ ...details, page: `${pathname}${search}` }).toString()}`
  }

  return {
    ways: ["github", "google", "email"],
    async start({ url }) {
      return redirect(signInPage(url))
    },
    async finish(request) {
      const url = new URL(request.url)

      if (request.method === "GET") {
        const provider = PROVIDERS.get(url.pathname)

        if (provider) {
          return leave(provider, findPage(url.searchParams.get("page"), address))
        }

        if (url.pathname === "/auth/email") {
          return showEmail(request)
        }

        return url.pathname === "/auth/callback" ? comeBack(request, url) : notFound()
      }

      const answer = new Map([
        ["/auth/code", sendCode],
        ["/auth/session", enterWithCode],
        ["/auth/email", confirmEmail],
        ["/auth/email/code", sendConfirmation],
        ["/auth/sign-out", signOut]
      ]).get(url.pathname)

      if (!answer || request.method !== "POST") {
        return notFound()
      }

      return isSameSite(request) ? answer(request) : refuse(403, "This request came from another website.")
    },
    async findSession(request) {
      const open = await openSession(request)

      if (!open || open === "unknown") {
        return open
      }

      const { user, renewedCookie } = open

      return {
        reviewer: { id: user.id, name: nameOf(user), email: user.email, accounts: new Map() },
        readHeaders: () => (renewedCookie ? [["set-cookie", renewedCookie]] : [])
      }
    }
  }
}

const writeSession = (value: string) => writeCookie(SESSION, value, { seconds: SESSION_SECONDS })
const keepSession = ({ sealedSession }: AuthenticationResponse) => writeSession(sealedSession!)
const forget = (name: string) => writeCookie(name, "", { seconds: 0 })

/** An address can open a project, so nobody may get in with one that isn't theirs. */
function checkEmail(answer: AuthenticationResponse): AuthenticationResponse {
  if (!answer.user.emailVerified) {
    throw new Error("Nobody has confirmed this person’s email address. Turn on email verification in WorkOS.")
  }

  return answer
}

/** What has to survive the way to GitHub or Google and back. */
const writeAttempt = (attempt: Readonly<Record<string, string>>) =>
  writeCookie(ATTEMPT, new URLSearchParams(attempt).toString(), { seconds: ATTEMPT_SECONDS })

const readAttempt = (request: Request) => new URLSearchParams(readCookie(request, ATTEMPT))

/** WorkOS uses this to notice attacks, such as one computer that tries many people's codes. */
function describe({ headers }: Request) {
  const ipAddress = headers.get("cf-connecting-ip")
  const userAgent = headers.get("user-agent")

  return { ...(ipAddress && { ipAddress }), ...(userAgent && { userAgent }) }
}

async function readBody(request: Request): Promise<Partial<Record<"code" | "email" | "page", string>>> {
  const body: Partial<Record<"code" | "email" | "page", string>> | null = await request.json().catch(() => null)

  return body ?? {}
}

const needsInvitation = (error: Error) => error instanceof OauthException && error.error === SIGN_UP_NOT_ALLOWED

/** Whether WorkOS answered, and the answer was no. */
function isRefused(error: Error): boolean {
  return (
    error instanceof NotFoundException ||
    error instanceof UnprocessableEntityException ||
    (error instanceof GenericServerException && error.status >= 400 && error.status < 500 && error.status !== 429)
  )
}

function explain(error: Error): Response {
  if (error instanceof RateLimitExceededException) {
    return refuse(429, "Wait a minute, then try again.")
  }

  report(error)

  return refuse(503, NOT_WORKING)
}

/** Nobody can solve this on the page, so it goes to the Worker's log. */
const report = (error: Error) => console.error("WorkOS didn’t answer as expected.", error)

function redirect(location: string, cookies: readonly string[] = []): Response {
  return withCookies(new Response(null, { status: 302, headers: { location } }), cookies)
}

const done = (cookies: readonly string[] = []) => withCookies(new Response(null, { status: 204 }), cookies)
const notFound = () => new Response("There is nothing at this address.", { status: 404 })

function withCookies(response: Response, cookies: readonly string[]): Response {
  response.headers.set("cache-control", "no-store")
  cookies.forEach((cookie) => response.headers.append("set-cookie", cookie))

  return response
}
