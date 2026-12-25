import { z } from "zod"
import { organizationSchema, platformSchema, platformByName } from "./model.ts"

export const remoteId = z.string().regex(/^[a-zA-Z0-9_-]{1,150}$/)
export const https = z.url({ protocol: /^https$/ })

export const invitePlatforms = z.enum([
  "facebook",
  "instagram",
  "linkedin",
  "twitter",
  "threads",
  "tiktok",
  "youtube",
  "pinterest",
  "bluesky",
  "snapchat",
  "googlebusiness"
])

export const requestDetails = z.strictObject({
  message: z.string().trim().max(1200).optional(),
  recipient: z.email().max(254).optional()
})

export type RequestDetails = z.infer<typeof requestDetails>

export const actionSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("connect"),
      platform: platformSchema,
      account: remoteId.optional(),
      shop: z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/)
        .optional()
    })
    .refine((v) => v.platform !== "shopify" || !!v.shop),
  z
    .strictObject({
      action: z.literal("invite"),
      replaces: z.uuid().optional(),
      details: requestDetails.optional(),
      platforms: z
        .array(invitePlatforms)
        .min(1)
        .max(invitePlatforms.options.length)
        .refine((items) => new Set(items).size === items.length),
      account: remoteId.optional()
    })
    .refine((v) => !v.account || v.platforms.length === 1),
  z.object({ action: z.literal("revoke"), invite: remoteId }),
  z.object({
    action: z.literal("select"),
    connection: remoteId,
    options: z
      .array(z.string().min(1).max(500))
      .min(1)
      .max(25)
      .refine((v) => v.length === new Set(v).size)
  }),
  z.object({ action: z.enum(["disconnect", "park", "unpark", "check", "blogs"]), account: remoteId })
])

export type ProviderAction = z.infer<typeof actionSchema>

export const option = z.object({
  id: z.string(),
  name: z.string(),
  detail: z.string().nullish(),
  connected: z.boolean().optional()
})

const portalStep = z.object({ platform: invitePlatforms, connected: z.boolean(), name: z.string().optional() })

const note = z.object({ sender: z.string().optional(), message: z.string().optional() })

export const portal = note.extend({
  simulation: z.boolean().optional(),
  workspaceName: z.string(),
  organizationName: z.string(),
  expiresAt: z.iso.datetime(),
  steps: z.array(portalStep.extend({ url: https.optional() })).min(1)
})

export type Portal = z.infer<typeof portal>

const invitation = note.extend({
  id: z.uuid(),
  sentAt: z.iso.datetime().optional(),
  recipient: z.email().optional(),
  renewalRequested: z.boolean().optional(),
  steps: z.array(portalStep).min(1),
  status: z.enum(["pending", "complete", "expired", "revoked", "revoking"]),
  inviteUrl: z.url({ protocol: /^https?$/ }).optional(),
  expiresAt: z.iso.datetime()
})

export type Invitation = z.infer<typeof invitation>

const emailScope = z.strictObject({
  workspaceId: z.string().min(1).max(250),
  invite: z.uuid(),
  timeZone: z
    .string()
    .min(1)
    .max(80)
    .refine((timeZone) => {
      try {
        return !!new Intl.DateTimeFormat("en-US", { timeZone }).resolvedOptions().timeZone
      } catch {
        return false
      }
    })
})

export const emailCommand = z.discriminatedUnion("action", [
  emailScope.partial({ invite: true }).extend({ action: z.literal("preview") }),
  emailScope.extend({
    action: z.literal("send"),
    recipient: z.email().max(254),
    version: z.string().regex(/^[0-9a-f]{64}$/)
  })
])

export const emailPreview = z.object({
  from: z.string().optional(),
  recipient: z.string().optional(),
  invite: z.uuid().optional(),
  subject: z.string(),
  html: z.string(),
  version: z.string(),
  unavailable: z.string().optional(),
  sentAt: z.iso.datetime().optional()
})

export type EmailPreview = z.infer<typeof emailPreview>

export const acceptedEmail = z.object({ recipient: z.email(), sentAt: z.iso.datetime() })

export const health = z.object({
  id: remoteId,
  status: z.string(),
  needsReconnect: z.boolean(),
  canPost: z.boolean(),
  canFetchAnalytics: z.boolean(),
  tokenExpiresAt: z.string().nullish(),
  tokenNeedsRefresh: z.boolean(),
  issues: z.array(z.string())
})

export const blog = z.object({ accountId: remoteId, id: z.string(), title: z.string() })
export const accessCode = z.object({ code: z.string(), botUsername: z.string(), instructions: z.array(z.string()) })

export const linked = z.object({
  accounts: organizationSchema.shape.accounts,
  invites: z.array(invitation),
  options: z.array(option),
  connection: remoteId.optional(),
  status: z.string().optional(),
  pending: z.array(remoteId),
  warning: z.string().optional()
})

export const answer = z.object({
  ok: z.literal(true),
  authUrl: https.optional(),
  code: accessCode.optional(),
  health: health.optional(),
  blogs: z.array(blog).optional(),
  invite: invitation.required({ inviteUrl: true }).optional()
})

export function platformName(code: string) {
  return Array.from(platformByName).find(([, v]) => code === v)?.[0] ?? code
}
