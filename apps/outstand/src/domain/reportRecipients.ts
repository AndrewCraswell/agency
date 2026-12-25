import { z } from "zod"

const addresses = z.array(z.email().max(254)).max(10)

export function reportRecipients(input: string) {
  const parsed = addresses.safeParse(input.trim() ? input.split(",").map((item) => item.trim().toLowerCase()) : [])

  return parsed.success ? [...new Set(parsed.data)] : undefined
}

export const recipientList = z
  .string()
  .max(2560)
  .refine((input) => reportRecipients(input) !== undefined)
