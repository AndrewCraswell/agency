import { z } from "zod"

export const monthlyPrice = { Starter: 19, Pro: 39 }

const planChange = z.discriminatedUnion("action", [
  z.object({ action: z.literal("pause"), resumes: z.iso.date() }),
  z.object({ action: z.literal("cancel"), reason: z.string().optional() }),
  z.object({ action: z.literal("starter"), workspace: z.string(), accounts: z.array(z.string()).max(3) }),
  z.object({ action: z.literal("upgrade") })
])

export type PlanChange = z.infer<typeof planChange>

export const billingExample = z.object({
  lastFour: z.string().regex(/^\d{4}$/),
  card: z.string().max(16),
  email: z.email(),
  invoices: z.array(z.object({ date: z.iso.date(), cents: z.number().int().positive() })).max(12),
  upgrade: z.object({
    workspaces: z.number().int().positive(),
    cost: z.number().int().positive(),
    credit: z.number().int().nonnegative()
  }),
  renewal: z.iso.date(),
  change: planChange.optional(),
  reason: z.string().optional()
})

export function getBillingExample(value: string | undefined) {
  if (!value) {
    return
  }

  try {
    return billingExample.safeParse(JSON.parse(value)).data
  } catch {
    return
  }
}

export function dollars(amount: number) {
  return amount.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2
  })
}

export function afterPause(renewal: string, months: number) {
  const start = new Date(renewal + "T00:00Z")
  const last = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months + 1, 0))
  last.setUTCDate(Math.min(last.getUTCDate(), start.getUTCDate()))

  return last.toISOString().slice(0, 10)
}

export function formatDate(date: string) {
  return new Date(date + "T12:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
}

export function money(cents: number) {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" })
}
