import type { SignInAnswers } from "../src/review/withoutSignIn.ts"

/** The code that the demo takes. Every other one is wrong. */
export const DEMO_CODE = "418203"

const DEMO_EMAIL = "alex@contoso.com"
const HAS_NAME_AND_HOST = /^[^@\s]+@[^@\s]+$/

const DEMO_ACCOUNT = {
  id: "alex",
  name: "Alex Kim",
  email: DEMO_EMAIL,
  connections: [{ host: "github.com", account: "alexkim", state: "connected" }]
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
        return leadBack(searchParams.get("page") ?? "/", pathname.startsWith("/auth/connections/"))
    }
  }

  const { email, code }: { email?: string; code?: string } = await request.json()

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

export function refuse(status: number, message: string): Response {
  return Response.json({ message }, { status })
}
