import { sql } from "drizzle-orm"
import {
  customType,
  check,
  foreignKey,
  index,
  integer,
  primaryKey,
  sqliteTable,
  sqliteView,
  text,
  unique,
  uniqueIndex,
  type AnySQLiteColumn
} from "drizzle-orm/sqlite-core"

const key = () => text().notNull()
const count = () => integer().notNull()
const id = () => text().primaryKey()
const date = () => integer({ mode: "timestamp_ms" }).notNull()
const cascade = { onDelete: "cascade" } as const
const userId = () => key().references(() => user.id, cascade)

export const user = sqliteTable("user", {
  id: id(),
  name: key(),
  email: key().unique(),
  emailVerified: integer({ mode: "boolean" }).notNull().default(false),
  image: text(),
  createdAt: date(),
  updatedAt: date()
})

export const session = sqliteTable(
  "session",
  {
    id: id(),
    expiresAt: date(),
    token: key().unique(),
    createdAt: date(),
    updatedAt: date(),
    ipAddress: text(),
    userAgent: text(),
    userId: userId()
  },
  (t) => [index("session_owner").on(t.userId)]
)

export const account = sqliteTable(
  "account",
  {
    id: id(),
    accountId: key(),
    providerId: key(),
    userId: userId(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: integer({ mode: "timestamp_ms" }),
    refreshTokenExpiresAt: integer({ mode: "timestamp_ms" }),
    scope: text(),
    password: text(),
    createdAt: date(),
    updatedAt: date()
  },
  (t) => [unique().on(t.providerId, t.accountId), index("identity_owner").on(t.userId)]
)

export const verification = sqliteTable(
  "verification",
  {
    id: id(),
    identifier: key(),
    value: key(),
    expiresAt: date(),
    createdAt: date(),
    updatedAt: date()
  },
  (t) => [index("verification_identifier").on(t.identifier)]
)

export const organizations = sqliteTable("organizations", {
  id: id(),
  revision: count(),
  writeId: text("write_id").notNull(),
  settings: key()
})

const organizationId = () => organizationKey().references(() => organizations.id, cascade)
const organizationKey = () => text("organization_id").notNull()
const workspaceKey = () => text("workspace_id").notNull()
const validJson = (column: AnySQLiteColumn) => check("valid_" + column.name, sql`json_valid(${column})`)

const rowKey = (t: { organizationId: AnySQLiteColumn; id: AnySQLiteColumn }) =>
  primaryKey({ columns: [t.organizationId, t.id] })

const storedColumns = () => ({ organizationId: organizationId(), id: key(), position: count(), data: key() })

export const workspaces = sqliteTable("workspaces", storedColumns(), (t) => [rowKey(t), validJson(t.data)])

const workspaceRef = (parent: AnySQLiteColumn, workspaceId: AnySQLiteColumn) =>
  foreignKey({ columns: [parent, workspaceId], foreignColumns: [workspaces.organizationId, workspaces.id] }).onDelete(
    "cascade"
  )

export const promotions = sqliteTable(
  "promotions",
  { organizationId: organizationId(), workspaceId: workspaceKey(), revision: count(), data: key() },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.workspaceId] }),
    workspaceRef(t.organizationId, t.workspaceId),
    validJson(t.data)
  ]
)

// The generated key keeps JSON updates and the relational workspace constraint in sync.
const workspaceColumns = () => ({
  ...storedColumns(),
  workspaceId: workspaceKey().generatedAlwaysAs(
    sql`CASE WHEN json_valid(data) THEN json_extract(data,'$.workspaceId') END`
  )
})

function storedRows<T extends string>(name: T) {
  return sqliteTable(name, workspaceColumns(), (t) => [
    rowKey(t),
    validJson(t.data),
    index(name + "_by_workspace").on(t.organizationId, t.workspaceId, t.position),
    workspaceRef(t.organizationId, t.workspaceId)
  ])
}

export const posts = sqliteTable("posts", workspaceColumns(), (t) => [
  rowKey(t),
  validJson(t.data),
  workspaceRef(t.organizationId, t.workspaceId),
  unique().on(t.organizationId, t.workspaceId, t.id),
  index("posts_by_workspace").on(t.organizationId, t.workspaceId, t.position),
  index("post_dates").on(t.organizationId, t.workspaceId, sql`json_extract(data,'$.date')`),
  index("post_state").on(t.organizationId, t.workspaceId, sql`json_extract(data,'$.status')`)
])

export const conversations = storedRows("conversations")

export const reports = sqliteTable("reports", workspaceColumns(), (t) => [
  rowKey(t),
  validJson(t.data),
  workspaceRef(t.organizationId, t.workspaceId),
  uniqueIndex("one_generated_report")
    .on(t.organizationId, t.workspaceId, sql`json_extract(data,'$.period')`)
    .where(sql`json_extract(data,'$.sourceReport') IS NOT NULL`)
])

export const media = storedRows("media")
export const accounts = storedRows("accounts")
export const metrics = storedRows("metrics")
export const alerts = storedRows("alerts")

export const organizationMembers = sqliteTable(
  "organization_members",
  {
    organizationId: organizationId(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, cascade),
    role: key()
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.userId] }),
    check("member_role", sql`role IN ('Owner','Admin','Member')`),
    uniqueIndex("organization_owner")
      .on(t.organizationId)
      .where(sql`role='Owner'`),
    index("organizations_by_user").on(t.userId)
  ]
)

const grantFields = () => ({ organizationId: organizationKey(), workspaceId: workspaceKey(), role: key() })
const grantRole = () => check("workspace_role", sql`role IN ('Admin','Editor','Contributor','Reviewer')`)

export const workspaceGrants = sqliteTable(
  "workspace_grants",
  {
    ...grantFields(),
    userId: text("user_id").notNull()
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.userId, t.workspaceId] }),
    grantRole(),
    workspaceRef(t.organizationId, t.workspaceId),
    foreignKey({
      columns: [t.organizationId, t.userId],
      foreignColumns: [organizationMembers.organizationId, organizationMembers.userId]
    }).onDelete("cascade")
  ]
)

export const organizationSessions = sqliteTable(
  "organization_sessions",
  {
    sessionId: text("session_id")
      .primaryKey()
      .references(() => session.id, cascade),
    organizationId: organizationId(),
    workspaceId: workspaceKey(),
    userId: text("user_id").notNull()
  },
  (t) => [
    foreignKey({
      columns: [t.organizationId, t.userId],
      foreignColumns: [organizationMembers.organizationId, organizationMembers.userId]
    }).onDelete("cascade")
  ]
)

export const organizationInvites = sqliteTable(
  "organization_invites",
  {
    id: id(),
    organizationId: organizationId(),
    issuer: userId(),
    email: key(),
    role: key(),
    digest: key().unique(),
    expires: count(),
    accepted: integer(),
    revoked: integer()
  },
  (t) => [
    unique().on(t.organizationId, t.id),
    check("invite_role", sql`role IN ('Admin','Member')`),
    index("invitations_for_organization").on(t.organizationId, t.email)
  ]
)

export const invitationGrants = sqliteTable("invitation_grants", { ...grantFields(), invite: key() }, (t) => [
  primaryKey({ columns: [t.organizationId, t.invite, t.workspaceId] }),
  grantRole(),
  workspaceRef(t.organizationId, t.workspaceId),
  foreignKey({
    columns: [t.organizationId, t.invite],
    foreignColumns: [organizationInvites.organizationId, organizationInvites.id]
  }).onDelete("cascade")
])

export const organizationTokens = sqliteTable("organization_tokens", {
  digest: id(),
  session: key().references(() => session.id, cascade),
  scope: key(),
  expires: count()
})

export const organizationProperties = sqliteTable(
  "organization_properties",
  { organizationId: organizationId(), kind: key(), id: key(), value: text() },
  (t) => [primaryKey({ columns: [t.organizationId, t.kind, t.id] })]
)

export const organizationEvents = sqliteTable(
  "organization_events",
  { sequence: integer().primaryKey(), organizationId: organizationId(), message: key() },
  (t) => [index("organization_recent").on(t.organizationId, sql`sequence DESC`)]
)

export const resourceVersions = sqliteTable(
  "resource_versions",
  { organizationId: organizationId(), kind: key(), id: key(), modified: count() },
  (t) => [primaryKey({ columns: [t.organizationId, t.kind, t.id] })]
)

export const commitChecks = sqliteTable("commit_checks", { valid: count() }, () => [
  check("resource_changed", sql`valid=1`)
])

export const activity = sqliteTable(
  "activity",
  { organizationId: organizationId(), id: key(), at: key(), data: key() },
  (t) => [rowKey(t), validJson(t.data), index("recent_activity").on(t.organizationId, sql`at DESC`)]
)

// The worker binds binary values directly without a Node Buffer conversion.
const blob = customType<{ data: ArrayBuffer }>({ dataType: () => "blob" })

export const uploads = sqliteTable(
  "uploads",
  { organizationId: organizationId(), id: key(), mime: key(), content: blob().notNull() },
  (t) => [rowKey(t)]
)

export const uploadChunks = sqliteTable(
  "upload_chunks",
  { organizationId: organizationKey(), id: key(), sequence: count(), content: blob().notNull() },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.id, t.sequence] }),
    foreignKey({ columns: [t.organizationId, t.id], foreignColumns: [uploads.organizationId, uploads.id] }).onDelete(
      "cascade"
    )
  ]
)

export const mediaAccess = sqliteTable(
  "media_access",
  { organizationId: organizationKey(), id: key(), workspaceId: workspaceKey() },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.id] }),
    foreignKey({ columns: [t.organizationId, t.id], foreignColumns: [uploads.organizationId, uploads.id] }).onDelete(
      "cascade"
    )
  ]
)

export const channelLinks = sqliteTable(
  "channel_links",
  { organizationId: organizationId(), workspaceId: workspaceKey(), profile: key().unique(), connection: text() },
  (t) => [primaryKey({ columns: [t.organizationId, t.workspaceId] }), workspaceRef(t.organizationId, t.workspaceId)]
)

const channelRef = (t: { organizationId: AnySQLiteColumn; workspaceId: AnySQLiteColumn }) =>
  foreignKey({
    columns: [t.organizationId, t.workspaceId],
    foreignColumns: [channelLinks.organizationId, channelLinks.workspaceId]
  }).onDelete("cascade")

export const providerAccounts = sqliteTable(
  "provider_accounts",
  { organizationId: organizationKey(), workspaceId: workspaceKey(), id: key(), data: key() },
  (t) => [primaryKey({ columns: [t.organizationId, t.workspaceId, t.id] }), validJson(t.data), channelRef(t)]
)

export const observations = sqliteTable(
  "observations",
  {
    organizationId: organizationKey(),
    workspaceId: workspaceKey(),
    accountId: text("account_id").notNull(),
    post: key(),
    observedAt: text("observed_at").notNull(),
    data: key()
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.workspaceId, t.accountId, t.post, t.observedAt] }),
    workspaceRef(t.organizationId, t.workspaceId),
    validJson(t.data),
    index("observations_by_post").on(t.organizationId, t.workspaceId, t.post, t.observedAt)
  ]
)

export const providerJobs = sqliteTable(
  "provider_jobs",
  { organizationId: organizationKey(), workspaceId: workspaceKey(), account: key(), job: key() },
  (t) => [primaryKey({ columns: [t.organizationId, t.workspaceId, t.account] }), channelRef(t)]
)

export const connectionPortals = sqliteTable(
  "connection_portals",
  {
    id: id(),
    organizationId: organizationKey(),
    workspaceId: workspaceKey(),
    steps: key(),
    expires: count(),
    revoked: integer()
  },
  (t) => [
    validJson(t.steps),
    channelRef(t),
    workspaceRef(t.organizationId, t.workspaceId),
    index("portals_by_workspace").on(t.organizationId, t.workspaceId, sql`expires DESC`)
  ]
)

const portal = () => id().references(() => connectionPortals.id, cascade)

export const connectionRequests = sqliteTable("connection_requests", {
  portal: portal(),
  sender: text(),
  message: text(),
  recipient: text(),
  renewal: integer()
})

export const connectionEmails = sqliteTable("connection_emails", {
  portal: portal(),
  recipient: key(),
  accepted: count(),
  providerId: text("provider_id").notNull()
})

export const guestReviews = sqliteTable(
  "guest_reviews",
  {
    id: id(),
    organizationId: organizationKey(),
    workspaceId: workspaceKey(),
    email: key(),
    scope: key(),
    expires: count(),
    revoked: integer(),
    codeHash: text("code_hash"),
    codeExpires: integer("code_expires").notNull(),
    attempts: count().default(0),
    session: text().unique(),
    verified: integer()
  },
  (t) => [
    validJson(t.scope),
    workspaceRef(t.organizationId, t.workspaceId),
    index("guest_by_workspace").on(t.organizationId, t.workspaceId, sql`expires DESC`)
  ]
)

const reportRef = (t: { organizationId: AnySQLiteColumn; report: AnySQLiteColumn }) =>
  foreignKey({ columns: [t.organizationId, t.report], foreignColumns: [reports.organizationId, reports.id] }).onDelete(
    "cascade"
  )

export const reportLinks = sqliteTable(
  "report_links",
  {
    id: id(),
    organizationId: organizationKey(),
    report: key(),
    workspaceId: workspaceKey(),
    content: key(),
    created: count(),
    expires: count(),
    opened: integer(),
    revoked: integer()
  },
  (t) => [
    validJson(t.content),
    reportRef(t),
    workspaceRef(t.organizationId, t.workspaceId),
    uniqueIndex("active_report_link")
      .on(t.organizationId, t.report)
      .where(sql`revoked IS NULL`),
    index("report_history").on(t.organizationId, t.report, sql`created DESC`)
  ]
)

export const reportSnapshots = sqliteTable(
  "report_snapshots",
  { organizationId: organizationKey(), report: key(), revision: count(), content: key() },
  (t) => [primaryKey({ columns: [t.organizationId, t.report, t.revision] }), reportRef(t)]
)

export const apiReceipts = sqliteTable(
  "api_receipts",
  {
    organizationId: organizationId(),
    actor: key(),
    operation: key(),
    requestKey: text("request_key").notNull(),
    intent: key(),
    location: key(),
    workspaceId: workspaceKey(),
    response: key(),
    created: count()
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.actor, t.operation, t.requestKey] }),
    unique().on(t.organizationId, t.location)
  ]
)

const resourceFields = () => ({
  organizationId: organizationKey(),
  workspaceId: workspaceKey(),
  id: key(),
  actor: key(),
  created: count()
})

const scopedKey = (t: { organizationId: AnySQLiteColumn; workspaceId: AnySQLiteColumn; id: AnySQLiteColumn }) => [
  rowKey(t),
  workspaceRef(t.organizationId, t.workspaceId)
]

export const reviewDecisions = sqliteTable(
  "review_decisions",
  { ...resourceFields(), review: key(), revision: count(), decision: key(), nextAction: text("next_action").notNull() },
  (t) => [
    ...scopedKey(t),
    check("review_vote", sql`decision in ('approve','request_changes')`),
    check("positive_revision", sql`revision>0`),
    index("by_review").on(t.organizationId, t.review, t.created),
    index("decisions_by_workspace").on(t.organizationId, t.workspaceId, t.created)
  ]
)

export const decisionTargets = sqliteTable(
  "decision_targets",
  {
    organizationId: organizationKey(),
    decision: key(),
    destination: key(),
    stage: key(),
    position: count()
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.decision, t.stage, t.destination] }),
    check("target_stage", sql`stage in ('accepted','remaining')`),
    foreignKey({
      columns: [t.organizationId, t.decision],
      foreignColumns: [reviewDecisions.organizationId, reviewDecisions.id]
    }).onDelete("cascade")
  ]
)

export const publications = sqliteTable(
  "publications",
  { ...resourceFields(), post: key(), revision: count().default(1) },
  (t) => [
    ...scopedKey(t),
    unique().on(t.organizationId, t.workspaceId, t.id, t.post),
    index("publications_by_post").on(t.organizationId, t.workspaceId, t.post)
  ]
)

export const reservationBatches = sqliteTable(
  "reservation_batches",
  { ...resourceFields(), revision: count().default(1) },
  (t) => [
    ...scopedKey(t),
    unique().on(t.organizationId, t.workspaceId, t.id),
    index("batches_by_workspace").on(t.organizationId, t.workspaceId, t.created)
  ]
)

export const reservations = sqliteTable(
  "reservations",
  {
    organizationId: organizationKey(),
    id: key(),
    batch: key(),
    workspaceId: workspaceKey(),
    post: key(),
    destination: key(),
    version: key(),
    localTime: text("local_time").notNull(),
    zone: key(),
    offset: text(),
    instant: count(),
    publication: text()
  },
  (t) => [
    rowKey(t),
    unique().on(t.organizationId, t.workspaceId, t.destination, t.instant),
    unique().on(t.organizationId, t.post, t.destination, t.version),
    foreignKey({
      columns: [t.organizationId, t.workspaceId, t.post],
      foreignColumns: [posts.organizationId, posts.workspaceId, posts.id]
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.workspaceId, t.batch],
      foreignColumns: [reservationBatches.organizationId, reservationBatches.workspaceId, reservationBatches.id]
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.organizationId, t.workspaceId, t.publication, t.post],
      foreignColumns: [publications.organizationId, publications.workspaceId, publications.id, publications.post]
    }),
    index("by_batch").on(t.organizationId, t.batch)
  ]
)

export const deliveries = sqliteTable(
  "deliveries",
  {
    organizationId: organizationId(),
    id: key(),
    publication: key(),
    post: key(),
    workspaceId: workspaceKey(),
    actor: key(),
    destination: key(),
    platform: key(),
    version: key(),
    content: key(),
    state: key(),
    due: count(),
    lease: text(),
    leaseUntil: integer("lease_until"),
    attempt: key(),
    retryable: count().default(0),
    retries: count().default(0),
    url: text()
  },
  (t) => [
    rowKey(t),
    foreignKey({
      columns: [t.organizationId, t.workspaceId, t.publication, t.post],
      foreignColumns: [publications.organizationId, publications.workspaceId, publications.id, publications.post]
    }).onDelete("cascade"),
    check(
      "delivery_state",
      sql`state IN ('pending','sending','cancelled','unknown','published','held','failed','needs_review')`
    ),
    index("deliveries_by_workspace").on(t.organizationId, t.workspaceId, t.post),
    check("delivery_retry_limit", sql`retries between 0 and 5 and retryable in (0,1)`),
    uniqueIndex("single_pending_delivery")
      .on(t.organizationId, t.post, t.destination, t.version)
      .where(sql`state NOT IN ('cancelled','published')`),
    index("publication_deliveries").on(t.organizationId, t.publication),
    index("due_deliveries").on(t.state, t.due)
  ]
)

const deliveryRef = (t: { organizationId: AnySQLiteColumn; delivery: AnySQLiteColumn }) =>
  foreignKey({
    columns: [t.organizationId, t.delivery],
    foreignColumns: [deliveries.organizationId, deliveries.id]
  }).onDelete("cascade")

export const deliveryAttempts = sqliteTable(
  "delivery_attempts",
  { organizationId: organizationKey(), delivery: key(), id: key(), state: key(), created: count(), updated: count() },
  (t) => [primaryKey({ columns: [t.organizationId, t.delivery, t.id] }), deliveryRef(t)]
)

export const providerReceipts = sqliteTable(
  "provider_receipts",
  {
    organizationId: organizationKey(),
    delivery: key(),
    remoteId: key(),
    platformPostId: text("platform_post_id"),
    request: key()
  },
  (t) => [primaryKey({ columns: [t.organizationId, t.delivery] }), deliveryRef(t)]
)

export const inboxSources = sqliteTable(
  "inbox_sources",
  {
    organizationId: organizationKey(),
    workspaceId: workspaceKey(),
    thread: key(),
    accountId: key(),
    remoteId: key(),
    kind: key()
  },
  (t) => [primaryKey({ columns: [t.organizationId, t.thread] }), workspaceRef(t.organizationId, t.workspaceId)]
)

export const inboxReceipts = sqliteTable(
  "inbox_receipts",
  {
    organizationId: organizationKey(),
    thread: key(),
    id: key(),
    remoteId: key(),
    created: count()
  },
  (t) => [
    primaryKey({ columns: [t.organizationId, t.id] }),
    foreignKey({
      columns: [t.organizationId, t.thread],
      foreignColumns: [inboxSources.organizationId, inboxSources.thread]
    }).onDelete("cascade")
  ]
)

export const simulatedReceipts = sqliteTable(
  "simulated_receipts",
  { organizationId: organizationKey(), delivery: key(), url: key() },
  (t) => [primaryKey({ columns: [t.organizationId, t.delivery] }), deliveryRef(t)]
)

export const outbox = sqliteTable(
  "outbox",
  {
    organizationId: organizationId(),
    id: key(),
    topic: key(),
    payload: key(),
    due: count(),
    state: key().default("pending"),
    attempts: count().default(0),
    lease: text(),
    leaseUntil: integer("lease_until"),
    error: text(),
    created: count(),
    completed: integer()
  },
  (t) => [
    rowKey(t),
    validJson(t.payload),
    check("job_status", sql`state IN ('pending','running','completed','dead')`),
    index("outbox_due").on(t.state, t.due)
  ]
)

export const simulatedEvents = sqliteTable(
  "simulated_events",
  { organizationId: organizationId(), id: key(), topic: key(), payload: key(), created: count() },
  (t) => [rowKey(t), validJson(t.payload)]
)

export const simulatedMail = sqliteTable("simulated_mail", {
  id: id(),
  recipient: key(),
  subject: key(),
  content: key(),
  created: count()
})

export const mailbox = sqliteTable(
  "mailbox",
  {
    organizationId: organizationId(),
    id: key(),
    workspaceId: text("workspace_id"),
    recipient: key(),
    subject: key(),
    content: key(),
    topic: key(),
    created: count(),
    attachment: text(),
    expires: integer()
  },
  (t) => [
    rowKey(t),
    workspaceRef(t.organizationId, t.workspaceId),
    index("mailbox_timeline").on(t.organizationId, t.created)
  ]
)

export const deliveryFaults = sqliteTable(
  "delivery_faults",
  { organizationId: organizationKey(), delivery: key(), outcome: key() },
  (t) => [primaryKey({ columns: [t.organizationId, t.delivery] }), deliveryRef(t)]
)

export const simulatedChannels = sqliteTable(
  "simulated_channels",
  {
    id: id(),
    profile: key().references(() => channelLinks.profile, cascade),
    platform: key(),
    label: key(),
    state: key(),
    name: key()
  },
  (t) => [unique().on(t.profile, t.platform)]
)

export const organizationProjection = sqliteView("organization_projection", {
  organizationId: organizationKey(),
  revision: count(),
  settings: key()
}).as(sql`
 SELECT w.id AS organization_id,w.revision,json_set(
 json_patch(w.settings,(SELECT json_group_object(id,value) FROM organization_properties WHERE organization_id=w.id AND kind='profile')),
 '$.preferences',json_patch(coalesce(json_extract(w.settings,'$.preferences'),'{}'),(SELECT json_group_object(id,value) FROM organization_properties WHERE organization_id=w.id AND kind='preferences')),
 '$.events',json((SELECT json_group_array(value) FROM (
 SELECT message value FROM (SELECT message FROM organization_events WHERE organization_id=w.id ORDER BY sequence DESC LIMIT 150)
 UNION ALL SELECT value FROM json_each(w.settings,'$.events') LIMIT 150)))) settings
 FROM organizations w`)
