import { z } from "zod"

const selection = z.object({ post: z.string(), channels: z.array(z.string()).min(1).max(20) })

export const decision = z.strictObject({
  batch: z.array(selection).min(1).max(100).optional(),
  revision: z.number().int(),
  post: z.string(),
  action: z.enum(["approve", "changes", "comment"]),
  channels: z.array(z.string()).min(1).max(20).optional(),
  replyTo: z.string().min(1).max(250).optional(),
  text: z.string().trim().max(4000)
})

export type ReviewInput = z.infer<typeof decision>
