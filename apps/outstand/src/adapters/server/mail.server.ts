import { drizzle } from "drizzle-orm/d1"
import { z } from "zod"
import { simulatedMail } from "../../db/schema.ts"
import type { Bindings } from "./auth.server"

type Message = { to: string; subject: string; text: string; html?: string; key?: string }

export async function sendMail(env: Bindings, message: Message, send: typeof fetch = fetch) {
  if (!env.MAIL_FROM || !env.RESEND_API_KEY) {
    throw new Error("Email delivery is unavailable.")
  }

  const { key, ...content } = message

  if (env.simulation) {
    const id = key ?? crypto.randomUUID()
    await drizzle(env.DB)
      .insert(simulatedMail)
      .values({
        id,
        recipient: message.to,
        subject: message.subject,
        content: JSON.stringify(content),
        created: Date.now()
      })
      .onConflictDoNothing()

    return id
  }

  const headers = new Headers({ Authorization: "Bearer " + env.RESEND_API_KEY, "Content-Type": "application/json" })

  if (key) {
    headers.set("Idempotency-Key", key)
  }

  const response = await send("https://api.resend.com/emails", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
    headers,
    body: JSON.stringify({ from: env.MAIL_FROM, ...content })
  })

  if (!response.ok) {
    throw new Error("Email delivery failed.")
  }

  return z.object({ id: z.string().min(1) }).parse(await response.json()).id
}
