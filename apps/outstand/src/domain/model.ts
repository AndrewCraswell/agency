import { z } from "zod"
import { cloudLibrary, cloudOrigin, validCloudReferences } from "./cloudMedia.ts"
import { identity, choice } from "./identity.ts"
import { isVideoSource } from "./media.ts"
import { clientCopySchema } from "./reportCopySchema.ts"
import { recipientList } from "./reportRecipients.ts"
import { reportSetting } from "./reportSettings.ts"

const key = z.string().min(1).max(150)
const label = z.string().max(250)
const copy = z.string().max(60000)

const reviewDetails = z
  .object({ date: label, title: key, descriptions: z.array(copy).max(10), location: label })
  .optional()

const postFormat = z.enum(["Social", "Text", "Article"])
const savedTerms = z.array(z.object({ name: key, value: z.string().trim().min(1).max(500) })).max(100)

const template = z.object({
  id: key,
  title: key,
  body: copy,
  description: label.optional(),
  branding: z.object({ name: key, color: z.string().regex(/^#[0-9a-f]{6}$/i), logo: label.optional() }).optional(),
  format: postFormat,
  channels: z.array(key).min(1).max(20),
  asset: label,
  alt: copy,
  gallery: z.array(key).max(9).optional()
})

export type PostTemplate = z.infer<typeof template>

export const workspaceSchema = z.object({
  id: key,
  name: key,
  site: label,
  templates: z.array(template).optional(),
  cloudLibrary: cloudLibrary.optional(),
  calendarNotes: z
    .array(
      z.object({
        id: key,
        date: z.iso.date(),
        title: key,
        body: copy,
        shared: z.boolean(),
        color: z.enum(["Teal", "Green", "Amber", "Rose", "Blue"])
      })
    )
    .optional(),
  monthlyGoal: z.number().int().min(0).max(100).optional(),
  commitments: z
    .array(z.object({ name: key, period: z.enum(["Week", "Month"]), count: z.number().int().min(1).max(100) }))
    .optional(),
  goal: z.number().int().min(0).max(100),
  voice: copy,
  hashtags: copy,
  hashtagSets: savedTerms.optional(),
  savedLocations: savedTerms.optional(),
  location: label,
  colors: z
    .array(z.string().regex(/^#[0-9a-f]{6}$/i))
    .max(6)
    .optional(),
  writingRules: z.array(label).optional(),
  tones: z.array(z.string().trim().min(1).max(40)).max(6).optional(),
  voiceExamples: z.array(z.string().trim().min(1).max(500)).max(10).optional(),
  wording: z
    .array(z.object({ avoid: label, prefer: label }))
    .max(40)
    .optional(),
  logo: label.optional(),
  cover: label.optional(),
  mark: z.enum(["coffee", "bakery", "books", "tea", "wine", "market"]).optional()
})

export const stepDefinition = z.strictObject({
  name: z.string(),
  editors: z.string(),
  scope: z.enum(["All content", "Copy", "Media"]),
  role: z.enum(["Admins", "Editors"]).optional(),
  rule: z.enum(["Anyone", "Two editors", "Everyone", "At least"]),
  count: z.number().optional(),
  hours: z.number().optional(),
  condition: z.enum(["Labels", "Accounts", "Channels"]).optional(),
  matches: z.array(z.string()).optional()
})

export const postContent = z.object({
  title: key,
  workspaceId: key,
  format: postFormat,
  body: copy,
  channels: z
    .array(key)
    .max(20)
    .refine((values) => new Set(values).size === values.length),
  labels: z.array(key).max(40).optional(),
  accountIds: z.array(key).max(60).optional(),
  variants: z.record(key, copy),
  channelMedia: z.record(key, z.array(z.object({ asset: key, alt: copy })).max(10)).optional(),
  video: z.boolean().optional(),
  instagramCrops: z
    .record(
      key,
      z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100), zoom: z.number().min(100).max(220) })
    )
    .optional(),
  gallery: z.array(key).max(9).optional(),
  asset: label,
  alt: copy
})

const revision = z.number().int().positive()

export const postSchema = postContent.extend({
  id: key,
  status: z.enum(["Draft", "In review", "Approved", "Scheduled", "Changes requested", "Published", "On hold"]),
  date: label,
  clientReview: z.array(key).optional(),
  reviewScope: z.array(key).optional(),
  reviewEmails: z.array(z.email().max(254)).max(100).optional(),
  reviewRound: key.optional(),
  steps: z
    .array(stepDefinition.extend({ votes: z.array(z.email()).max(50) }))
    .max(6)
    .optional(),
  requestedAt: z.iso.datetime().optional(),
  sharedAt: z.iso.datetime().optional(),
  remindedAt: z.iso.datetime().optional(),
  requiredApprovals: z.number().int().min(1).max(100).optional(),
  scheduleAfterApproval: z.boolean().optional(),
  reviewBy: z.iso.datetime().optional(),
  reviewException: z.string().trim().min(1).max(250).optional(),
  skipInternalReview: z.boolean().optional(),
  skippedSteps: z.array(z.number().int().min(0).max(5)).max(6).optional(),
  reviewMembersOnly: z.boolean().optional(),
  approvals: z
    .array(
      z.object({
        name: key,
        role: z.enum(["Editor", "Reviewer"]),
        at: z.iso.datetime().optional(),
        reviewer: z.string().max(254).optional(),
        mine: z.boolean().optional(),
        round: key.optional(),
        member: key.optional(),
        versions: z
          .record(
            key,
            z.object({ details: reviewDetails, caption: copy, firstComment: copy, media: z.array(label).max(10) })
          )
          .optional(),
        channels: z.array(key).optional(),
        revision: z.number().int().positive()
      })
    )
    .optional(),
  previousApproval: z
    .record(
      key,
      z.object({
        revision: z.number().int().positive(),
        details: reviewDetails,
        caption: copy,
        firstComment: copy,
        mediaChanged: z.boolean()
      })
    )
    .optional(),
  comments: z
    .array(
      z.object({
        author: key,
        text: copy,
        private: z.boolean(),
        at: label,
        replies: z
          .array(z.strictObject({ author: key, text: z.string().trim().min(1).max(4000), at: z.iso.datetime() }))
          .max(100)
          .optional(),
        resolved: z.object({ by: key, at: z.iso.datetime() }).optional(),
        revision: z.number().int().positive().optional(),
        round: key.optional(),
        channels: z.array(key).optional()
      })
    )
    .optional(),
  delivery: z
    .record(
      key,
      z.object({
        status: z.enum(["Scheduled", "Published", "Failed", "On hold", "Changes requested"]),
        detail: label,
        rejected: z.array(z.object({ id: key, attempt: key, accountId: key })).optional(),
        corrections: z.record(key, key).optional(),
        revision: z.number().int().positive()
      })
    )
    .optional(),
  revision,
  notes: z.array(copy),
  history: z.array(postContent.extend({ revision })).max(15)
})

const count = z.number().int().nonnegative()

const deliverySnapshot = z
  .object({
    planned: count,
    published: count,
    formats: z.object({ Social: count, Article: count, Text: count }),
    videos: count.optional(),
    rows: z.array(z.object({ name: key, published: count, pending: count, goal: count }))
  })
  .refine(
    ({ planned, published, formats, videos }) =>
      published <= planned &&
      formats.Social + formats.Article + formats.Text === published &&
      (videos ?? 0) <= formats.Social
  )

export type DeliverySnapshot = z.infer<typeof deliverySnapshot>

const measurements = z.array(
  z.object({
    id: key,
    workspaceId: key,
    post: key,
    channel: key,
    dailyReach: z.record(label, z.number().int().nonnegative()).optional(),
    lifetimeReach: count.optional(),
    impressions: count.optional(),
    observedAt: z.iso.datetime().optional(),
    importedAt: z.iso.datetime().optional(),
    source: z.enum(["sample", "file", "account", "boost"]).optional(),
    // null confirms an organic-only result. An absent field means no breakdown was reported.
    boost: z
      .object({
        clicks: count.optional(),
        dailyReach: z.record(z.iso.date(), count),
        spendUsd: z.number().nonnegative()
      })
      .nullish(),
    reach: z.number(),
    engagements: z.number(),
    clicks: z.number(),
    followers: z.number()
  })
)

const monthlyResults = z.object({
  reach: count,
  engagements: count,
  clicks: count,
  followers: count,
  paid: z
    .object({
      reach: count,
      spendUsd: z.number().nonnegative(),
      clicks: count.optional(),
      organicReach: count.optional()
    })
    .optional(),
  dailyReach: z.array(count.nullable()).min(28).max(31)
})

const reportSnapshot = monthlyResults.extend({
  topPosts: z.array(z.object({ title: key, format: key, asset: label, reach: count })).max(4),
  previous: monthlyResults.optional(),
  priorPeriod: label.optional(),
  capturedAt: z.iso.datetime().optional(),
  delivery: deliverySnapshot.optional(),
  channels: z
    .array(z.object({ name: key, reach: count, engagements: count, clicks: count, followers: count }))
    .optional(),
  boost: z.object({ spendUsd: z.number().nonnegative(), reach: count, title: key }).optional()
})

export const organizationSchema = z.object({
  name: label,
  displayName: label,
  selected: label,
  preferences: z.record(key, copy),
  events: z.array(label).max(150),
  audit: z
    .array(
      z.object({
        id: key,
        actor: label,
        at: z.iso.datetime(),
        workspaceId: label,
        action: key,
        detail: copy,
        target: key,
        post: key.optional(),
        event: key.optional(),
        delivery: z.array(key).optional()
      })
    )
    .max(500)
    .optional(),
  workspaces: z.array(workspaceSchema),
  posts: z.array(postSchema),
  conversations: z.array(
    z.object({
      id: key,
      workspaceId: key,
      name: key,
      channel: key,
      kind: label,
      body: copy,
      reply: copy,
      notes: z.array(copy),
      state: z.enum(["Open", "Later", "Done"]),
      receivedAt: z.iso.datetime().optional(),
      accountId: key.optional(),
      lastSequence: z.number().int().positive().optional(),
      pendingReply: z
        .object({ id: z.uuid(), body: copy, resolve: z.boolean(), state: z.enum(["Queued", "Failed"]) })
        .optional(),
      sentiment: z.enum(["Question", "Positive", "Negative", "Neutral"]).optional(),
      autoReply: z
        .strictObject({
          sequence: z.number().int().positive(),
          revision: z.number().int().positive(),
          matched: z.enum(["Keywords", "Sentiment", "Keywords and sentiment"]),
          mode: z.enum(["Fixed", "Suggested"]),
          state: z.enum(["Review", "Automatic", "Approved", "Sent", "Failed", "Dismissed"])
        })
        .optional(),
      contact: key.optional(),
      subject: label.optional(),
      profile: z.object({ handle: label, location: label, followingSince: z.iso.date() }).optional(),
      followUps: z
        .array(
          z.object({ body: copy, receivedAt: z.iso.datetime(), direction: z.enum(["outbound", "inbound"]).optional() })
        )
        .optional(),
      post: key.optional()
    })
  ),
  reports: z.array(
    z.object({
      id: key,
      workspaceId: key,
      title: key,
      body: copy,
      period: label,
      recipient: recipientList,
      preparedAt: z.iso.datetime().optional(),
      sourceReport: key.optional(),
      sentAt: z.iso.date().optional(),
      delivery: z.iso.date().optional(),
      snapshot: reportSnapshot.optional(),
      clientCopy: clientCopySchema.optional(),
      clientChart: z
        .object({
          dailyReach: monthlyResults.shape.dailyReach,
          prior: monthlyResults.shape.dailyReach.optional(),
          priorPeriod: label.optional(),
          topPosts: reportSnapshot.shape.topPosts.optional()
        })
        .optional(),
      sections: z.array(key)
    })
  ),
  media: z.array(
    z.object({
      id: key,
      workspaceId: key,
      name: key,
      src: z.string().regex(/^\/(?:art|api\/(?:guest\/)?media)\/[\w.-]+$/),
      origin: cloudOrigin.optional(),
      alt: copy,
      folder: label.optional(),
      tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
      pinned: z.boolean()
    })
  ),
  accounts: z.array(
    z.object({
      id: key,
      workspaceId: key,
      name: key,
      platform: key,
      state: key,
      expiresAt: z.iso.datetime().optional(),
      inbox: z.enum(["Replies and DMs", "Comments", "Not available"]).optional()
    })
  ),
  metrics: measurements,
  paidMetrics: measurements.optional(),
  alerts: z.array(
    z.object({
      id: key,
      workspaceId: key,
      title: key,
      action: key,
      destination: key,
      time: key,
      kind: key,
      at: z.iso.datetime().optional(),
      post: key.optional(),
      thread: key.optional(),
      read: z.boolean()
    })
  )
})

export type Organization = z.infer<typeof organizationSchema>

export type Post = z.infer<typeof postSchema>

export type Workspace = z.infer<typeof workspaceSchema>

export const collections = [
  "workspaces",
  "posts",
  "conversations",
  "reports",
  "media",
  "accounts",
  "metrics",
  "alerts"
] as const

export function hasValidReferences(w: Organization) {
  const workspaces = new Set(w.workspaces.map((c) => c.id))
  const images = new Map(w.media.map((m) => [m.id, m.workspaceId]))
  const sources = new Map(w.media.map((m) => [m.id, m.src]))
  const posts = new Map(w.posts.map((p) => [p.id, p.workspaceId]))

  if ((w.selected && !workspaces.has(w.selected)) || !validCloudReferences(w)) {
    return false
  }

  for (const name of collections) {
    const records = w[name]

    if (new Set(records.map((r) => r.id)).size !== records.length) {
      return false
    }

    if (records.some((r) => "workspaceId" in r && !workspaces.has(r.workspaceId))) {
      return false
    }
  }

  const monthly = w.reports.filter((r) => w.preferences[reportSetting(r.id, "repeat")] === "on")

  if (new Set(monthly.map((r) => r.workspaceId)).size !== monthly.length) {
    return false
  }

  function photo(id: string, workspaceId: string) {
    return images.get(id) === workspaceId && !isVideoSource(sources.get(id) ?? "")
  }

  return (
    w.workspaces.every(
      ({ id, templates = [] }) =>
        new Set(templates.map((t) => t.id)).size === templates.length &&
        templates.every(
          (t) =>
            (!t.branding || (!!t.asset && (!t.branding.logo || photo(t.branding.logo, id)))) &&
            (!t.asset || photo(t.asset, id)) &&
            (!t.gallery?.length || t.gallery.every((asset) => photo(asset, id)))
        )
    ) &&
    w.workspaces.every((c) => (!c.cover || images.get(c.cover) === c.id) && (!c.logo || images.get(c.logo) === c.id)) &&
    w.posts.every((post) =>
      [post, ...post.history].every(
        (p) =>
          p.workspaceId === post.workspaceId &&
          (!p.asset || images.get(p.asset) === p.workspaceId) &&
          (!p.variants.videoSrc ||
            (isVideoSource(p.variants.videoSrc) &&
              (p.variants.videoSrc.startsWith("/art/") || sources.get(p.asset) === p.variants.videoSrc))) &&
          Object.entries(p.channelMedia ?? {}).every(
            ([channel, photos]) =>
              p.channels.includes(channel) &&
              new Set(photos.map((image) => image.asset)).size === photos.length &&
              photos.every((image) => images.get(image.asset) === p.workspaceId)
          ) &&
          Object.keys(p.instagramCrops ?? {}).every((id) => images.get(id) === p.workspaceId) &&
          (!p.gallery?.length ||
            (!!p.asset &&
              new Set([p.asset, ...p.gallery]).size === p.gallery.length + 1 &&
              p.gallery.every((id) => images.get(id) === p.workspaceId)))
      )
    ) &&
    w.reports.every(
      (report) =>
        report.snapshot?.topPosts.every((post) => !post.asset || images.get(post.asset) === report.workspaceId) ?? true
    ) &&
    w.conversations.every((c) => !c.post || posts.get(c.post) === c.workspaceId) &&
    w.metrics.every((m) => posts.get(m.post) === m.workspaceId)
  )
}

export const snapshot = z.object({ revision: z.number().int().nonnegative(), document: organizationSchema })

export const organizationResponse = snapshot.extend({
  sampleId: z.string().optional(),
  guestExpires: z.number().optional(),
  demo: z.boolean(),
  preview: z.boolean(),
  email: label,
  session: identity.optional(),
  choices: z.array(choice).default([]),
  connected: z.boolean()
})

export const revisionResponse = snapshot
  .pick({ revision: true })
  .extend({ ...organizationSchema.pick({ alerts: true, audit: true }).shape, document: organizationSchema.optional() })

export const connectionPlatforms = {
  Instagram: "instagram",
  Facebook: "facebook",
  TikTok: "tiktok",
  LinkedIn: "linkedin",
  YouTube: "youtube",
  X: "twitter",
  Threads: "threads",
  Pinterest: "pinterest",
  "Google Business": "googlebusiness",
  Bluesky: "bluesky",
  Reddit: "reddit",
  Snapchat: "snapchat",
  Telegram: "telegram",
  WhatsApp: "whatsapp",
  Discord: "discord",
  Slack: "slack"
} as const

export const platformSchema = z.enum({
  ...connectionPlatforms,
  WordPress: "wordpress",
  Wix: "wix",
  Shopify: "shopify",
  Webflow: "webflow"
})

export const platformByName = new Map<string, string>(Object.entries(platformSchema.enum))

export const channels = Object.keys(connectionPlatforms)

export const sites = ["WordPress", "Shopify", "Wix", "Webflow"]
export const statuses = postSchema.shape.status.options

export function emptyOrganization(displayName: string): Organization {
  return {
    name: "",
    displayName,
    selected: "",
    preferences: {},
    events: [],
    workspaces: [],
    posts: [],
    conversations: [],
    reports: [],
    media: [],
    accounts: [],
    metrics: [],
    alerts: []
  }
}
