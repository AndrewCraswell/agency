import { z } from "zod"

// These rows are illustrations in a demo organization and never grant access.
export const sampleDirectory = z
  .array(
    z.object({
      name: z.string().min(1).max(150),
      email: z.email(),
      role: z.string().max(50),
      workspaceId: z.string().max(150).optional(),
      status: z.enum(["Pending", "Expired"]).optional(),
      lastSeen: z.iso.datetime().optional()
    })
  )
  .max(20)

export function readDirectory(value: string | undefined) {
  if (!value) {
    return []
  }

  try {
    return sampleDirectory.safeParse(JSON.parse(value)).data ?? []
  } catch {
    return []
  }
}
