import { z } from "zod"
import { blog, remoteId } from "./connections.ts"

const context = { workspaceId: z.string().min(1).max(150), accountId: remoteId }

export const lookup = z.discriminatedUnion("kind", [
  z.strictObject({ ...context, kind: z.literal("blogs") }),
  z.strictObject({ ...context, kind: z.literal("places"), query: z.string().trim().min(2).max(120) })
])

export const places = z.object({
  data: z.array(z.object({ id: z.string().min(1), name: z.string().min(1), address: z.string() }))
})

export const choices = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("places"), places: places.shape.data }),
  z.object({ kind: z.literal("blogs"), blogs: z.array(blog) })
])

export type Lookup = z.infer<typeof lookup>

export type Choices = z.infer<typeof choices>
