import { z } from "zod"

const row = z.object({ label: z.string(), value: z.string(), detail: z.string().optional() })

export const clientCopySchema = z.object({
  organizationName: z.string(),
  accent: z
    .string()
    .regex(/^#[0-9a-f]{6}$/i)
    .optional(),
  editorial: z.boolean(),
  workspaceName: z.string(),
  title: z.string(),
  period: z.string(),
  body: z.string(),
  metrics: z.array(row),
  groups: z.array(z.object({ title: z.string(), rows: z.array(row) })),
  next: z.string()
})

export type ClientCopy = z.infer<typeof clientCopySchema>
