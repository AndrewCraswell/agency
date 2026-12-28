import { NotImplementedError } from "./notImplemented.ts"

/** Answers the addresses under `/auth/`. The dashboard that we host has its own answers. */
export type SignInAnswers = (request: Request) => Promise<Response>

/** What the app asks for. A browser opens the other addresses. */
const QUESTIONS = new Set(["/auth/account", "/auth/email", "/auth/ways"])

/** The review on someone's own computer has no sign-in yet, so its pages say that. */
export const withoutSignIn: SignInAnswers = async ({ method, url }) => {
  if (method === "GET" && !QUESTIONS.has(new URL(url).pathname)) {
    return new Response(null, { status: 302, headers: { location: "/sign-in?problem=unavailable" } })
  }

  const { message, feature } = new NotImplementedError("signIn")

  return Response.json({ message, feature }, { status: 501 })
}
