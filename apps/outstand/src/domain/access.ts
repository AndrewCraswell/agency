import type { Identity } from "../domain/identity"
import { deliveryMethods, topics } from "./activity.ts"
import { currentVotes, pendingFor, reviewers, retainedVotes } from "./approval.ts"
import { clientCopy } from "./clientCopy.ts"
import { type Organization, type Post, hasValidReferences, emptyOrganization } from "./model.ts"
import {
  channelPhotos,
  firstComment,
  commentKey,
  supportsLocation,
  locationKey,
  postLocation,
  reviewVersion,
  videoSource
} from "./posts.ts"
import { enabled, sectionsFor } from "./reportSettings.ts"

const same = <T>(a: T, b: T) => JSON.stringify(a) === JSON.stringify(b)

function settingsFor(workspaceId: string, preferences: Organization["preferences"]) {
  const groups = ["paused-", "timezone-", "source-", "request-"].map((prefix) => prefix + workspaceId)

  const labels = [
    "Scheduling time zone",
    "Week starts on",
    "Show results to reviewers",
    "Review links expire after",
    "Approval workflow",
    "Review before scheduling",
    "Require review after edits",
    "Who must approve?",
    "Applies to",
    "approvalLabels",
    "Remind after",
    "Internal reminder",
    "approvalSteps",
    "Schedule after approval",
    "approvers",
    "When someone requests changes",
    "Require approval for boosts",
    "Review suggested auto-replies",
    "Writing service",
    "Provider",
    "Writing model",
    "Allow writing suggestions"
  ]

  return groups.concat(
    Object.keys(preferences).filter((key) => key.startsWith(workspaceId + "approvalAccount-")),
    labels.map((label) => workspaceId + label),
    topics.flatMap((topic) => deliveryMethods.map((method) => "notify-" + workspaceId + topic + method)),
    "digest"
  )
}

function reportKeys(reports: Organization["reports"]) {
  const options = [
    "nextSteps",
    "layout",
    "target",
    "goal",
    "deliveryNotes",
    "channels",
    "topPosts",
    "showNext",
    "boost",
    "comparisonMonths",
    "compare",
    "attachPdf",
    "branding",
    "reviewDelivery",
    "repeat",
    "schedule"
  ]

  return reports.flatMap((r) => options.map((key) => key + "-" + r.id))
}

export function eligible(w: Organization, workspaceId: string, who: string) {
  if (w.preferences[workspaceId + "Who must approve?"] !== "Everyone listed") {
    return true
  }

  return reviewers(w, workspaceId).includes(who)
}

export function shared(p: Post) {
  return p.status === "Approved" && p.channels.some((channel) => p.clientReview?.includes(channel))
}

function previouslyApproved(p: Post, reviewer: string, channels: string[], member: string) {
  const captions: NonNullable<Post["previousApproval"]> = {}

  for (const vote of p.approvals ?? []) {
    if (
      vote.role !== "Reviewer" ||
      vote.member !== member ||
      vote.reviewer !== reviewer ||
      vote.revision >= p.revision
    ) {
      continue
    }

    for (const channel of channels) {
      const version = vote.versions?.[channel]

      if (version && vote.channels?.includes(channel) && (captions[channel]?.revision ?? 0) < vote.revision) {
        captions[channel] = {
          revision: vote.revision,
          details: version.details,
          caption: version.caption,
          firstComment: version.firstComment,
          mediaChanged: !same(version.media, reviewVersion(p, channel).media)
        }
      }
    }
  }

  return Object.keys(captions).length ? captions : undefined
}

function visiblePost(p: Post, reviewer: string, scope: string[], member?: string): Post {
  const channels = p.channels.filter((c) => scope.includes(c))

  const usesShared = channels.some((channel) => !p.channelMedia?.[channel])

  const channelMedia = Object.fromEntries(
    Object.entries(p.channelMedia ?? {}).filter(([channel]) => channels.includes(channel))
  )

  const variants = Object.fromEntries(channels.map((c) => [c, p.variants[c] ?? p.body]))
  const instagram = channels.includes("Instagram")

  const crops = Object.fromEntries(
    Object.entries(p.instagramCrops ?? {}).filter(
      ([key]) => instagram && channelPhotos(p, "Instagram").some((photo) => photo.asset === key)
    )
  )

  if (instagram && p.variants.type) {
    variants.type = p.variants.type
  }

  for (const channel of channels) {
    if (supportsLocation(channel)) {
      variants[locationKey(channel)] = postLocation(p, channel)
    }

    const comment = firstComment(p, channel)

    if (comment) {
      variants[commentKey(channel)] = comment
    }
  }

  if (usesShared) {
    if (videoSource(p)) {
      variants.videoSrc = videoSource(p)
    }

    for (const asset of p.gallery ?? []) {
      const key = "alt-" + asset

      if (p.variants[key]) {
        variants[key] = p.variants[key]
      }
    }
  }

  return {
    id: p.id,
    workspaceId: p.workspaceId,
    title: p.title,
    format: p.format,
    status: p.status,
    date: p.date,
    revision: p.revision,
    reviewBy: p.reviewBy,
    remindedAt: p.remindedAt,
    scheduleAfterApproval: p.scheduleAfterApproval,
    requiredApprovals: p.requiredApprovals,
    previousApproval: member ? previouslyApproved(p, reviewer, channels, member) : undefined,
    approvals: p.approvals
      ?.filter(
        (v) =>
          v.revision === p.revision &&
          (v.role === "Editor" || v.round === p.reviewRound) &&
          (v.channels?.length ? v.channels.some((c) => channels.includes(c)) : v.role === "Editor")
      )
      .map((v) => ({
        role: v.role,
        name: v.name,
        at: v.at,
        revision: v.revision,
        channels: v.channels?.filter((c) => channels.includes(c)),
        mine: v.reviewer === reviewer
      })),
    video: usesShared ? p.video : undefined,
    asset: usesShared ? p.asset : "",
    gallery: usesShared ? p.gallery : undefined,
    alt: usesShared ? p.alt : "",
    channelMedia: Object.keys(channelMedia).length ? channelMedia : undefined,
    body: p.variants[channels[0]] ?? p.body,
    channels,
    clientReview: shared(p) ? pendingFor(p, reviewer).filter((c) => channels.includes(c)) : [],
    variants,
    notes: [],
    history: [],
    comments: p.comments
      ?.filter(
        (c) =>
          !c.private &&
          !!p.reviewRound &&
          c.round === p.reviewRound &&
          c.revision === p.revision &&
          !!c.channels?.length &&
          c.channels.every((channel) => channels.includes(channel))
      )
      .map(({ author, text, at, channels: related, resolved, replies }) => ({
        replies,
        author,
        text,
        at,
        private: false,
        channels: related,
        resolved
      })),
    instagramCrops: Object.keys(crops).length ? crops : undefined
  }
}

export function project(
  w: Organization,
  a: Identity,
  displayName: string,
  email = "",
  audience: "member" | "guest" = "member"
): Organization {
  if (a.role !== "Member") {
    return { ...w, displayName }
  }

  const workspace = w.workspaces.find((c) => c.id === a.workspaceId)
  const doc = { ...emptyOrganization(displayName), name: w.name, selected: a.workspaceId }

  if (!workspace) {
    return doc
  }

  const scoped = (r: { workspaceId: string }) => r.workspaceId === a.workspaceId
  const media = w.media.filter(scoped)
  const posts = w.posts.filter(scoped)

  if (a.access === "Reviewer") {
    const who = email.toLowerCase() || a.user

    const visible = posts.flatMap((p) => {
      if (
        !["Approved", "Scheduled", "Changes requested", "Published"].includes(p.status) ||
        !(p.reviewEmails?.includes(who) ?? eligible(w, a.workspaceId, who)) ||
        (audience === "guest" && p.reviewMembersOnly)
      ) {
        return []
      }

      const scope = [
        ...new Set([
          ...(shared(p) ? (p.clientReview ?? []) : []),
          ...currentVotes(p).flatMap((v) => v.channels ?? []),
          ...(p.status === "Changes requested" && p.sharedAt ? (p.reviewScope ?? []) : [])
        ])
      ].filter((channel) => !p.reviewScope || p.reviewScope.includes(channel))

      if (!p.channels.some((c) => scope.includes(c))) {
        return []
      }

      return [visiblePost(p, who, scope, audience === "guest" ? undefined : a.user)]
    })

    const assets = new Set(
      visible.flatMap((p) => p.channels.flatMap((channel) => channelPhotos(p, channel).map((photo) => photo.asset)))
    )

    for (const post of visible) {
      if (post.video && post.asset) {
        assets.add(post.asset)
      }
    }

    const reports =
      audience === "guest" || w.preferences[a.workspaceId + "Show results to reviewers"] !== "yes"
        ? []
        : w.reports
            .filter((r) => scoped(r) && r.sentAt && r.snapshot)
            .map((r) => {
              const copy = clientCopy(w, r)
              const shared = (key: string) => enabled(w, r.id, key)

              const chart =
                r.snapshot && sectionsFor(r).includes("Reach")
                  ? {
                      dailyReach: r.snapshot.dailyReach,
                      prior: shared("compare") ? r.snapshot.previous?.dailyReach : undefined,
                      priorPeriod: shared("compare") ? r.snapshot.priorPeriod : undefined,
                      topPosts: shared("topPosts") ? r.snapshot.topPosts : undefined
                    }
                  : undefined

              return {
                id: r.id,
                title: r.title,
                period: r.period,
                body: r.body,
                workspaceId: r.workspaceId,
                sentAt: r.sentAt,
                recipient: "",
                sections: [],
                clientCopy: copy,
                clientChart: chart
              }
            })

    for (const report of reports) {
      for (const post of report.clientChart?.topPosts ?? []) {
        assets.add(post.asset)
      }
    }

    return {
      ...doc,
      workspaces: [
        {
          id: workspace.id,
          name: workspace.name,
          mark: workspace.mark,
          site: workspace.site,
          goal: 0,
          calendarNotes: audience === "guest" ? undefined : workspace.calendarNotes?.filter((n) => n.shared),
          location: "",
          voice: "",
          hashtags: ""
        }
      ],
      preferences: Object.fromEntries(
        Object.entries(w.preferences).filter(([key]) => key === a.workspaceId + "Scheduling time zone")
      ),
      reports,
      posts: visible,
      media: media
        .filter((m) => assets.has(m.id))
        .map(({ id, workspaceId, src }) => ({ id, workspaceId, src, name: "Media", alt: "", pinned: false }))
    }
  }

  const team = a.access !== "Contributor"

  const reports = team ? w.reports.filter(scoped) : []

  const preferences = Object.fromEntries(
    settingsFor(a.workspaceId, w.preferences)
      .concat(reportKeys(reports))
      .filter((k) => k in w.preferences)
      .map((k) => [k, w.preferences[k]])
  )

  return {
    ...doc,
    preferences,
    workspaces: [workspace],
    posts,
    media,
    accounts: w.accounts.filter(scoped),
    conversations: team ? w.conversations.filter(scoped) : [],
    reports,
    alerts: team ? w.alerts.filter(scoped) : [],
    paidMetrics: team ? w.paidMetrics?.filter(scoped) : undefined,
    metrics: team ? w.metrics.filter(scoped) : []
  }
}

function allowedPosts(w: Organization, before: Post[], after: Post[], contributor: boolean) {
  const prior = new Map(before.map((p) => [p.id, p]))
  const next = new Map(after.map((p) => [p.id, p]))

  if (before.some((p) => !next.has(p.id) && (contributor || p.status === "Published"))) {
    return false
  }

  return after.every((p) => {
    const old = prior.get(p.id)

    if (same(old, p)) {
      return true
    }

    if (!validDecisions(w, old, p)) {
      return false
    }

    if (p.status === "Published" || old?.status === "Published" || !same(p.delivery, old?.delivery)) {
      return false
    }

    if (!contributor) {
      return !(
        p.status === "Scheduled" &&
        ((old?.status === "Approved" && old.clientReview?.length) || p.clientReview?.length)
      )
    }

    return (
      (!old || ["Draft", "Changes requested"].includes(old.status)) &&
      ["Draft", "In review", "Changes requested"].includes(p.status) &&
      same(p.comments ?? [], old?.comments ?? []) &&
      (p.status === "In review" || same(p.clientReview ?? [], old?.clientReview ?? []))
    )
  })
}

function validDecisions(w: Organization, old: Post | undefined, p: Post) {
  const approvals = old?.approvals ?? []

  if (
    p.status === "Scheduled" &&
    (p.clientReview?.length || (old?.clientReview?.length && old.status === "Approved"))
  ) {
    return false
  }

  if (old && p.reviewRound !== old.reviewRound && p.status !== "Scheduled") {
    const carried = retainedVotes(w, old, p)

    if (carried.length && same([...approvals, ...carried], p.approvals)) {
      return true
    }
  }

  return same(approvals, p.approvals ?? [])
}

export function merge(full: Organization, submitted: Organization, a: Identity, name: string): Organization | null {
  if (a.access === "Reviewer" || submitted.accounts.length) {
    return null
  }

  const old = project(full, a, name)

  if (!same(old.metrics, submitted.metrics)) {
    return null
  }

  // Workspace IDs also bind permissions and provider profiles. Never repurpose them through a document edit.
  if (old.workspaces.some((c) => !submitted.workspaces.some((v) => v.id === c.id))) {
    return null
  }

  if (a.role !== "Member") {
    if (a.role !== "Owner" && submitted.preferences.plan !== full.preferences.plan) {
      return null
    }

    const prior = new Map(full.posts.map((p) => [p.id, p]))

    if (submitted.posts.some((p) => !validDecisions(full, prior.get(p.id), p))) {
      return null
    }

    return { ...submitted, displayName: full.displayName }
  }

  const own = a.workspaceId
  const admin = a.access === "Admin"
  const contributor = a.access === "Contributor"

  const workspaceSettings = (w: Organization) =>
    w.workspaces.map((workspace) => (contributor ? workspace : { ...workspace, cloudLibrary: undefined }))

  if (
    submitted.workspaces.length !== 1 ||
    submitted.workspaces[0]?.id !== own ||
    (!admin && !same(workspaceSettings(old), workspaceSettings(submitted))) ||
    !allowedPosts(full, old.posts, submitted.posts, contributor)
  ) {
    return null
  }

  if (
    contributor &&
    (submitted.media.some((item) => item.origin && !old.media.some((m) => m.id === item.id)) ||
      !same(submitted.conversations, old.conversations) ||
      !same(submitted.reports, old.reports) ||
      !same(submitted.alerts, old.alerts) ||
      old.media.some(
        (m) =>
          !same(
            m,
            submitted.media.find((item) => item.id === m.id)
          )
      ))
  ) {
    return null
  }

  const scoped = <T extends { workspaceId: string }>(all: T[], items: T[]) => [
    ...all.filter((item) => item.workspaceId !== own),
    ...items
  ]

  if (
    [submitted.posts, submitted.media, submitted.conversations, submitted.reports, submitted.alerts].some((items) =>
      items.some((item) => item.workspaceId !== own)
    )
  ) {
    return null
  }

  const preferences = { ...full.preferences }

  if (admin) {
    for (const k of settingsFor(own, submitted.preferences)) {
      if (k in submitted.preferences) {
        preferences[k] = submitted.preferences[k]
      }
    }
  }

  if (!contributor) {
    for (const key of reportKeys(submitted.reports)) {
      if (key in submitted.preferences) {
        preferences[key] = submitted.preferences[key]
      }
    }
  }

  const result = {
    ...full,
    preferences,
    workspaces: full.workspaces.map((c) => (c.id === own ? submitted.workspaces[0] : c)),
    posts: scoped(full.posts, submitted.posts),
    media: scoped(full.media, submitted.media),
    conversations: contributor ? full.conversations : scoped(full.conversations, submitted.conversations),
    reports: contributor ? full.reports : scoped(full.reports, submitted.reports),
    alerts: contributor ? full.alerts : scoped(full.alerts, submitted.alerts)
  }

  return hasValidReferences(result) ? result : null
}
