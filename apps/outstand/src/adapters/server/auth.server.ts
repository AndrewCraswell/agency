import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { drizzle } from "drizzle-orm/d1"
import { user, account, session, verification } from "../../db/schema.ts"
import { sendMail } from "./mail.server"

export interface Bindings {
  RESEND_API_KEY?: string
  MAIL_FROM?: string
  DB: D1Database
  BETTER_AUTH_SECRET: string
  BETTER_AUTH_URL?: string
  ZERNIO_API_KEY?: string
  FIRECRAWL_API_KEY?: string
  simulation?: boolean
}

export function auth(env: Bindings, origin: string) {
  const baseURL = env.BETTER_AUTH_URL ?? origin

  const local = ["127.0.0.1", "localhost"].includes(new URL(baseURL).hostname)

  async function send(to: string, subject: string, url: string) {
    await sendMail(env, {
      to,
      subject,
      text: subject + "\n\n" + url + "\n\nIf you did not request this, ignore this email."
    })
  }

  return betterAuth({
    appName: "Outstand",
    baseURL,
    secret: env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(drizzle(env.DB), { provider: "sqlite", schema: { user, account, session, verification } }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      requireEmailVerification: !local,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: ({ user, url }) => send(user.email, "Reset your Outstand password", url)
    },
    emailVerification: {
      sendOnSignUp: !local,
      autoSignInAfterVerification: true,
      sendVerificationEmail: ({ user, url }) => send(user.email, "Verify your Outstand email", url)
    },
    session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
    trustedOrigins: [baseURL]
  })
}
