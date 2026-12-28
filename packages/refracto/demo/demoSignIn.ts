import { readCode, TERMINAL_PAGE, type TerminalProblem, type WaitingTerminal } from "../src/review/terminalSignIn.ts"
import type { SignInAnswers } from "../src/review/withoutSignIn.ts"

/** The code that the demo takes. Every other one is wrong. */
export const DEMO_CODE = "418203"

/** The code that the terminal in the demo shows. */
export const DEMO_TERMINAL_CODE = "WDJB-MJHT"

export const DEMO_TERMINAL: WaitingTerminal = {
  computer: "ALEX-LAPTOP",
  system: "windows",
  secondsLeft: 300,
  connects: null
}

const DEMO_EMAIL = "alex@contoso.com"
const HAS_NAME_AND_HOST = /^[^@\s]+@[^@\s]+$/

const CONNECTION = { host: "github.com", account: "alexkim", state: "connected" }

export const DEMO_ACCOUNT = { id: "alex", name: "Alex Kim", email: DEMO_EMAIL, connections: [CONNECTION] }

/** The person who has the demo's project open. */
export const ADA_ACCOUNT = {
  id: "ada",
  name: "Ada Kowalski",
  email: "ada@contoso.com",
  connections: [{ ...CONNECTION, account: "adakowalski" }]
}

/** Where the server asks for a connection. In the demo, everyone has one. */
const OFFER = "/offer"

/** Remembers whether GitHub is connected, for as long as the demo is open. */
export function createDemoSignIn(account = DEMO_ACCOUNT): SignInAnswers {
  let isConnected = true

  return async (request) => {
    const { pathname } = new URL(request.url)

    if (pathname === "/auth/account") {
      return Response.json({ ...account, connections: isConnected ? account.connections : [] })
    }

    if (pathname.startsWith("/auth/connections/") && !pathname.endsWith(OFFER)) {
      isConnected = request.method !== "DELETE"
    }

    return demoSignIn(request)
  }
}

/** Signs in anyone who knows the demo's code. Nobody gets an email. */
export const demoSignIn: SignInAnswers = async (request) => {
  const { pathname, searchParams } = new URL(request.url)

  if (request.method === "GET" && pathname === "/auth/ways") {
    return Response.json(["github", "google", "email"])
  }

  if (request.method === "GET") {
    switch (pathname) {
      case "/auth/account":
        return Response.json(DEMO_ACCOUNT)
      case "/auth/email":
        return Response.json({ email: DEMO_EMAIL })
      default:
        return leadBack(
          searchParams.get("page") ?? "/",
          pathname.startsWith("/auth/connections/") && !pathname.endsWith(OFFER)
        )
    }
  }

  const { email, code }: { email?: string; code?: string } = await request.json()

  if (pathname.startsWith("/auth/terminal/") && readCode(code ?? "") !== readCode(DEMO_TERMINAL_CODE)) {
    return refuseTerminal(404, "wrongCode")
  }

  if (pathname === "/auth/terminal/code") {
    return Response.json(DEMO_TERMINAL)
  }

  if (pathname === "/auth/terminal/connection/leave") {
    return Response.json({ address: `${TERMINAL_PAGE}?connection=connecting` })
  }

  if (pathname === "/auth/terminal/connection/state") {
    return Response.json({ state: "connected", account: CONNECTION.account, problem: null })
  }

  if (pathname === "/auth/code" && !HAS_NAME_AND_HOST.test(email ?? "")) {
    return refuse(400, "Enter a valid email address.")
  }

  if ((pathname === "/auth/session" || pathname === "/auth/email") && code !== DEMO_CODE) {
    return refuse(400, "This code isn’t right. Check the email.")
  }

  return new Response(null, { status: 204 })
}

/** GitHub says yes to everyone, and the page hears about it. */
function leadBack(page: string, isConnecting: boolean): Response {
  const location = isConnecting ? `${page}${page.includes("?") ? "&" : "?"}connection=connected` : page

  return new Response(null, { status: 302, headers: { location } })
}

/** The page has its own words for each reason. */
export function refuseTerminal(status: number, reason: TerminalProblem, headers?: HeadersInit): Response {
  return Response.json({ message: "This code doesn’t work.", reason }, { status, headers })
}

export function refuse(status: number, message: string): Response {
  return Response.json({ message }, { status })
}
