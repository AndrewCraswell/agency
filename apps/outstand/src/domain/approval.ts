import { reviewSteps, stepIndex, activeStep, castVote, stepError, editors, stepDeadline } from "./approvalSteps.ts"
import { workspaceZone, scheduleInstant } from "./clock.ts"
import { canManage, type Identity } from "./identity.ts"
import { postLabels } from "./labels.ts"
import type { Post, Organization } from "./model"
import { destinationContent, reviewError, validSchedule } from "./posts.ts"
import { overlappingChannel } from "./scheduling.ts"

export function reviewers(w: Organization, workspaceId: string) {
  return [
    ...new Set(
      (w.preferences[workspaceId + "approvers"] ?? "")
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    )
  ]
}

export function reviewChannels(w: Organization, post: Post) {
  const applies = w.preferences[post.workspaceId + "Applies to"]
  const workflow = w.preferences[post.workspaceId + "Approval workflow"]

  if (workflow === "Off" || (!workflow && !applies)) {
    return []
  }

  if (applies === "Selected labels") {
    const labels = approvalLabels(w.preferences[post.workspaceId + "approvalLabels"])

    return !labels.size || postLabels(post).some((label) => labels.has(label.toLowerCase())) ? post.channels : []
  }

  if (applies === "Selected accounts") {
    const selected = w.accounts.filter(
      (a) => a.workspaceId === post.workspaceId && w.preferences[post.workspaceId + "approvalAccount-" + a.id] === "yes"
    )

    const ids = post.variants.accountId ? [post.variants.accountId] : post.accountIds

    if (!selected.length) {
      return post.channels
    }

    return post.channels.filter((c) => selected.some((a) => a.platform === c && (!ids?.length || ids.includes(a.id))))
  }

  if (!applies || applies === "All channels") {
    return post.channels
  }

  return post.channels.filter((c) =>
    applies === "Instagram and Facebook" ? ["Instagram", "Facebook"].includes(c) : applies === c
  )
}

export function approvalLabels(labels = "") {
  return new Set(
    labels
      .toLowerCase()
      .split(",")
      .map((label) => label.trim())
      .filter(Boolean)
  )
}

export function suggestedReviewChannels(w: Organization, post: Post) {
  const required = reviewChannels(w, post)
  const applies = w.preferences[post.workspaceId + "Applies to"]

  if (applies === "No channels" || applies === "Selected accounts" || applies === "Selected labels") {
    return required
  }

  const selected = post.reviewScope ?? post.clientReview ?? []

  return w.preferences[post.workspaceId + "Approval workflow"] === "Off"
    ? []
    : post.channels.filter((channel) => required.includes(channel) || selected.includes(channel))
}

export function reviewDeadlineError(due: number | undefined, now: number, publication?: number) {
  if (due === undefined || !Number.isFinite(due)) {
    return "Choose a valid time outside the hour when the clocks change."
  }

  if (due <= now) {
    return "Choose a future review time or clear the deadline."
  }

  return publication && due >= publication ? "Set the deadline before the scheduled post." : ""
}

export function reviewChangeError(
  w: Organization,
  previous: Post | undefined,
  post: Post,
  now: number,
  actor?: Identity,
  email?: string
) {
  const issue = stepError(w, previous, post, actor, email)

  if (issue) {
    return issue
  }

  const starting = previous?.reviewRound !== post.reviewRound
  const rescheduled = post.scheduleAfterApproval && (previous?.date !== post.date || !previous?.scheduleAfterApproval)

  if (post.reviewBy && (post.reviewBy !== previous?.reviewBy || (rescheduled && post.status === "In review"))) {
    const zone = workspaceZone(w.preferences, post.workspaceId)
    const publication = post.scheduleAfterApproval ? scheduleInstant(post.date, zone) : undefined
    const error = reviewDeadlineError(Date.parse(post.reviewBy), now, publication)

    if (error) {
      return error
    }
  }

  if (
    actor &&
    !canManage(actor) &&
    previous?.status !== post.status &&
    ["Approved", "Scheduled"].includes(post.status)
  ) {
    const workflow = w.preferences[post.workspaceId + "Approval workflow"]
    const retained = starting && actor.access === "Editor" && !!post.steps && !activeStep(post)
    const direct = retained || workflow === "Off" || (starting && workflow === "One step" && post.clientReview?.length)

    if (!direct && (!previous || ["Draft", "Changes requested"].includes(previous.status))) {
      return "Send this post for internal review before approving it."
    }
  }

  if (!starting) {
    if (
      actor &&
      !post.reviewRound &&
      previous?.status !== post.status &&
      ["Draft", "Changes requested"].includes(previous?.status ?? "Draft") &&
      ["In review", "Approved", "Scheduled"].includes(post.status) &&
      w.preferences[post.workspaceId + "Approval workflow"] !== "Off"
    ) {
      return "Start a new review before approving this post."
    }

    if (
      post.reviewException !== previous?.reviewException ||
      post.skipInternalReview !== previous?.skipInternalReview ||
      JSON.stringify(post.skippedSteps) !== JSON.stringify(previous?.skippedSteps) ||
      post.reviewMembersOnly !== previous?.reviewMembersOnly
    ) {
      return "Start a new review to change guest access or skip a required approval."
    }

    if (previous?.reviewRound && ["In review", "Approved", "Scheduled"].includes(post.status)) {
      if (
        previous.workspaceId !== post.workspaceId ||
        previous.variants.accountId !== post.variants.accountId ||
        JSON.stringify(previous.accountIds) !== JSON.stringify(post.accountIds) ||
        JSON.stringify(previous.channels) !== JSON.stringify(post.channels)
      ) {
        return "Start a new review to change the destinations."
      }

      if (
        JSON.stringify(previous.clientReview) !== JSON.stringify(post.clientReview) ||
        JSON.stringify(previous.reviewScope) !== JSON.stringify(post.reviewScope) ||
        JSON.stringify(previous.reviewEmails) !== JSON.stringify(post.reviewEmails) ||
        previous.requiredApprovals !== post.requiredApprovals
      ) {
        return "Start a new review to change the approval steps."
      }
    }

    return ""
  }

  if (!post.reviewRound) {
    return post.status === "Draft" ? "" : "Start a new review before approving this post."
  }

  const scope = post.reviewScope ?? post.clientReview ?? []
  const omitted = reviewChannels(w, post).filter((channel) => !scope.includes(channel))

  if (
    (omitted.length || post.skipInternalReview || post.skippedSteps?.length || post.reviewException) &&
    (!canManage(actor) || !post.reviewException?.trim())
  ) {
    return "An admin must explain why this post can skip a required approval."
  }

  if (new Set(scope).size !== scope.length || scope.some((channel) => !post.channels.includes(channel))) {
    return "Choose channels included in this post."
  }

  if (actor && scope.length) {
    const emails =
      w.preferences[post.workspaceId + "Who must approve?"] === "Everyone listed"
        ? reviewers(w, post.workspaceId)
        : undefined

    if (
      post.requiredApprovals !== threshold(w, post.workspaceId) ||
      JSON.stringify(emails) !== JSON.stringify(post.reviewEmails)
    ) {
      return "The reviewer requirements changed. Start a new review."
    }
  }

  const pending = remainingChannels({ ...post, clientReview: scope })

  if (JSON.stringify(pending) !== JSON.stringify(post.clientReview ?? [])) {
    return "Check the outstanding client approvals."
  }

  return ""
}

export function threshold(w: Organization, workspaceId: string) {
  const rule = w.preferences[workspaceId + "Who must approve?"]

  if (rule === "Two reviewers") {
    return 2
  }

  if (rule === "Everyone listed") {
    return Math.max(1, reviewers(w, workspaceId).length)
  }

  return 1
}

export function currentVotes(p: Post) {
  return (p.approvals ?? []).filter(
    (v) => v.role === "Reviewer" && v.revision === p.revision && v.round === p.reviewRound
  )
}

export function pendingFor(p: Post, reviewer: string) {
  return (
    p.clientReview?.filter(
      (c) => p.channels.includes(c) && !currentVotes(p).some((v) => v.reviewer === reviewer && v.channels?.includes(c))
    ) ?? []
  )
}

export function scheduleApproved(w: Organization, p: Post, now: number) {
  const zone = workspaceZone(w.preferences, p.workspaceId)

  if (
    p.status === "Approved" &&
    !p.clientReview?.length &&
    p.scheduleAfterApproval &&
    w.preferences["paused-" + p.workspaceId] !== "yes" &&
    validSchedule(p.date, now, zone) &&
    !reviewError(p)
  ) {
    const conflict = w.posts.some(
      (other) =>
        other.id !== p.id &&
        other.workspaceId === p.workspaceId &&
        other.status === "Scheduled" &&
        scheduleInstant(other.date, zone) === scheduleInstant(p.date, zone) &&
        overlappingChannel(p, other, w.accounts)
    )

    if (!conflict) {
      return { ...p, status: "Scheduled" as const }
    }
  }

  return p
}

export function approveInternally(w: Organization, input: Post, now: Date, email = "", actor?: Identity): Post {
  let post = input

  if (activeStep(input)) {
    const steps = castVote(input, email, actor)

    if (!steps) {
      return input
    }

    post = { ...input, steps }

    if (activeStep(post)) {
      return stepIndex(input) !== stepIndex(post)
        ? { ...post, requestedAt: now.toISOString(), remindedAt: undefined }
        : post
    }
  }

  const pending = post.reviewRound ? post.clientReview : (post.clientReview ?? reviewChannels(w, post))

  return scheduleApproved(
    w,
    {
      ...post,
      status: "Approved",
      clientReview: pending,
      sharedAt: pending?.length ? now.toISOString() : undefined,
      requestedAt: now.toISOString(),
      remindedAt: undefined,
      requiredApprovals: post.requiredApprovals ?? threshold(w, post.workspaceId),
      reviewScope: post.reviewScope ?? pending,
      reviewRound: post.reviewRound ?? crypto.randomUUID(),
      reviewEmails:
        !post.reviewRound && w.preferences[post.workspaceId + "Who must approve?"] === "Everyone listed"
          ? reviewers(w, post.workspaceId)
          : post.reviewEmails,
      scheduleAfterApproval:
        post.scheduleAfterApproval ?? w.preferences[post.workspaceId + "Schedule after approval"] === "yes"
    },
    now.getTime()
  )
}

export function requestReview(w: Organization, post: Post, now: Date, contributor = false, previous?: Post): Post {
  const workflow = w.preferences[post.workspaceId + "Approval workflow"] ?? "In order"

  const defaults = reviewChannels(w, post)
  const reason = !contributor && post.reviewException?.trim()
  const skipInternal = !!reason && workflow === "In order" && !!post.skipInternalReview

  const skippedSteps =
    reason && workflow === "In order" && !skipInternal && post.skippedSteps?.length ? post.skippedSteps : undefined

  const selected = post.clientReview ?? defaults

  const channels =
    workflow === "Off" ? [] : post.channels.filter((c) => selected.includes(c) || (!reason && defaults.includes(c)))

  const next: Post = {
    ...post,
    status: "In review",
    sharedAt: undefined,
    requestedAt: now.toISOString(),
    remindedAt: undefined,
    clientReview: channels,
    reviewScope: channels,
    reviewException:
      reason && (skipInternal || skippedSteps || defaults.some((c) => !channels.includes(c))) ? reason : undefined,
    skipInternalReview: skipInternal || undefined,
    skippedSteps,
    reviewMembersOnly: !!channels.length && post.reviewMembersOnly ? true : undefined,
    reviewEmails:
      w.preferences[post.workspaceId + "Who must approve?"] === "Everyone listed"
        ? reviewers(w, post.workspaceId)
        : undefined,
    reviewRound: crypto.randomUUID(),
    requiredApprovals: threshold(w, post.workspaceId),
    scheduleAfterApproval:
      post.scheduleAfterApproval ?? w.preferences[post.workspaceId + "Schedule after approval"] === "yes"
  }

  next.steps = reviewSteps(w, next, previous, contributor)

  if (next.steps && !activeStep(next) && !contributor) {
    return approveInternally(w, next, now)
  }

  return !contributor && (workflow === "Off" || skipInternal || (workflow === "One step" && channels.length))
    ? approveInternally(w, next, now)
    : next
}

export function channelVersion(p: Post, c: string) {
  return JSON.stringify({
    workspaceId: p.workspaceId,
    accountId: p.variants.accountId,
    accounts: p.accountIds,
    content: destinationContent(p, c)
  })
}

export function retainedVotes(w: Organization, before: Post, after: Post) {
  if (
    !after.reviewRound ||
    w.preferences[after.workspaceId + "When someone requests changes"] !== "Keep previous approvals"
  ) {
    return []
  }

  return currentVotes(before).flatMap((v) => {
    if (after.reviewEmails && (!v.reviewer || !after.reviewEmails.includes(v.reviewer))) {
      return []
    }

    const channels = v.channels?.filter(
      (c) => after.reviewScope?.includes(c) && channelVersion(before, c) === channelVersion(after, c)
    )

    return channels?.length ? [{ ...v, channels, revision: after.revision, round: after.reviewRound }] : []
  })
}

export function approvalProgress(post: Post) {
  const votes = currentVotes(post)
  const required = post.requiredApprovals ?? 1

  return (post.clientReview ?? []).map((channel) => {
    const reviewers = new Set(votes.filter((v) => v.channels?.includes(channel)).map((v) => v.reviewer))

    return { channel, approved: reviewers.size, required }
  })
}

export function remainingChannels(post: Post) {
  return approvalProgress(post)
    .filter((item) => item.approved < item.required)
    .map((item) => item.channel)
}

export function reminderRecipients(p: Post, w: Organization, members: string[] = []) {
  if (p.status === "In review") {
    const step = activeStep(p)

    return step ? (step.role ? members : editors(step)).filter((e) => !step.votes.includes(e)) : []
  }

  return p.status === "Approved"
    ? (p.reviewEmails ?? reviewers(w, p.workspaceId)).filter((e) => pendingFor(p, e).length)
    : []
}

export function nextReminder(p: Post, w: Organization) {
  if (!p.requestedAt || (p.status !== "In review" && !(p.status === "Approved" && p.clientReview?.length))) {
    return
  }

  const delay =
    w.preferences[p.workspaceId + (p.status === "In review" ? "Internal reminder" : "Remind after")] ?? "24 hours"

  if (delay === "Never") {
    return
  }

  const next = Date.parse(p.remindedAt ?? p.requestedAt) + Number.parseInt(delay, 10) * 3600000
  const deadline = Math.min(p.reviewBy ? Date.parse(p.reviewBy) : Infinity, stepDeadline(p) ?? Infinity)

  return Number.isFinite(deadline) && deadline > Date.parse(p.remindedAt ?? p.requestedAt)
    ? Math.min(next, deadline)
    : next
}
