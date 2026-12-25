import { z } from "zod"

export const workspaceRole = z.enum(["Admin", "Editor", "Contributor", "Reviewer"])
export const organizationRole = z.enum(["Owner", "Admin", "Member"])
const key = z.string().min(1).max(150)
export const grants = z.record(key, workspaceRole)
export const membership = z.object({ role: organizationRole, grants })

export const identity = z.object({
  user: key,
  organizationId: key,
  name: z.string(),
  role: organizationRole,
  workspaceId: z.string(),
  access: z.enum(["Owner", ...workspaceRole.options])
})

export const choice = identity.extend({ label: z.string() })

export const roster = z.object({
  members: z.array(
    membership.extend({
      id: key,
      name: z.string(),
      email: z.string(),
      manageable: z.boolean(),
      active: z.number().nullable()
    })
  ),
  invitations: z.array(
    membership.extend({
      id: key,
      email: z.email(),
      expires: z.number(),
      status: z.enum(["Pending", "Expired", "Accepted", "Revoked"])
    })
  )
})

export const assignment = membership.extend({ role: z.enum(["Admin", "Member"]) })

export const command = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), name: z.string().trim().min(1).max(100) }),
  z.object({ action: z.literal("switch"), organizationId: key, workspaceId: z.string().max(150) }),
  z.object({ action: z.literal("accept"), token: z.string().regex(/^[a-f0-9]{64}$/) }),
  assignment.extend({ action: z.literal("invite"), email: z.email().max(250).toLowerCase() }),
  assignment.extend({ action: z.literal("update"), id: key }),
  z.object({ action: z.enum(["remove", "transfer", "revoke", "renew"]), id: key })
])

export type Identity = z.infer<typeof identity>

export type Assignment = z.infer<typeof assignment>

export type Command = z.infer<typeof command>

export type Directory = z.infer<typeof roster>

export function canManage(session?: Identity) {
  return !session || session.access === "Owner" || session.access === "Admin"
}

export function canSchedule(session?: Identity) {
  return canManage(session) || session?.access === "Editor"
}
