import { z } from "zod"

export const monthlyPrice = { Starter: 19, Pro: 39 }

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
  renewal: z.iso.date()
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
