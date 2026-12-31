import { approveInternally, requestReview } from "../domain/approval.ts"
import { workspaceZone } from "../domain/clock.ts"
import { canSchedule, type Identity } from "../domain/identity.ts"
import type { Organization, Post } from "../domain/model"
import { reviewError, canTransition, validSchedule } from "../domain/posts.ts"
import { reschedule } from "../domain/scheduling.ts"

type Selection = Pick<Post, "id" | "status" | "revision" | "reviewRound">

function sameVersion(post: Post, expected: Selection) {
  return (
    post.id === expected.id &&
    post.status === expected.status &&
    post.revision === expected.revision &&
    post.reviewRound === expected.reviewRound
  )
}

export function readyForApproval(post: Post) {
  return !post.steps?.length && canTransition(post, "In review")
}

function selectedVersions(w: Organization, selected: Selection[]) {
  const versions = new Map(selected.map((item) => [item.id, item]))

  return w.posts.filter((post) => {
    const expected = versions.get(post.id)

    return expected && sameVersion(post, expected)
  })
}

export function approveBatch(w: Organization, selected: Selection[], now: Date, actor?: Identity) {
  const targets = selectedVersions(w, selected)

  if (
    !canSchedule(actor) ||
    !selected.length ||
    targets.length !== selected.length ||
    !targets.every(readyForApproval)
  ) {
    return false
  }

  for (const post of targets) {
    Object.assign(post, approveInternally(w, post, now))
  }

  return true
}

export function reviewHeld(
  w: Organization,
  workspaceId: string,
  selected: Selection[],
  times: Record<string, string>,
  now: Date,
  actor?: Identity
) {
  const targets = selectedVersions(w, selected)

  if (
    !canSchedule(actor) ||
    !targets.length ||
    targets.length !== selected.length ||
    targets.some(
      (p) =>
        p.workspaceId !== workspaceId ||
        p.status !== "On hold" ||
        !!reviewError(p) ||
        !validSchedule(times[p.id] ?? p.date, now.getTime(), workspaceZone(w.preferences, p.workspaceId))
    )
  ) {
    return false
  }

  for (const post of targets) {
    post.date = times[post.id] ?? post.date
    Object.assign(
      post,
      requestReview(
        w,
        { ...post, reviewBy: undefined, skipInternalReview: undefined, reviewException: undefined },
        now,
        true
      )
    )
  }

  return true
}

export function recoverTime(w: Organization, expected: Selection, date: string, now: Date, actor?: Identity) {
  const post = w.posts.find((p) => sameVersion(p, expected))

  if (
    !post ||
    !["Approved", "Scheduled", "On hold"].includes(post.status) ||
    post.clientReview?.length ||
    !reschedule(w, new Map([[expected.id, date]]), now, actor)
  ) {
    return false
  }

  if (post.status === "Approved") {
    const updated = w.posts.find((p) => p.id === post.id)

    if (updated) {
      updated.status = "Scheduled"
    }
  }

  return true
}

export function setCommentResolution(
  w: Organization,
  expected: Post,
  index: number,
  resolved: boolean,
  now: Date,
  actor?: Identity
) {
  const item = w.posts.find((p) => sameVersion(p, expected))
  const comment = item?.comments?.[index]
  const original = expected.comments?.[index]

  if (
    !canSchedule(actor) ||
    !comment ||
    !original ||
    Boolean(comment.resolved) === resolved ||
    original.at !== comment.at ||
    original.text !== comment.text ||
    original.author !== comment.author ||
    original.resolved?.at !== comment.resolved?.at
  ) {
    return false
  }

  if (resolved) {
    comment.resolved = { by: (w.displayName || w.name).slice(0, 150), at: now.toISOString() }
  } else {
    delete comment.resolved
  }

  return true
}

export function addReviewComment(
  w: Organization,
  expected: Selection,
  text: string,
  internal: boolean,
  now: Date,
  channel?: string
) {
  const item = w.posts.find((p) => sameVersion(p, expected))

  if (!item || !text.trim() || (channel && !item.channels.includes(channel))) {
    return false
  }

  item.comments = [
    ...(item.comments ?? []),
    {
      text: text.trim(),
      at: now.toISOString(),
      author: w.displayName || w.name,
      private: internal,
      revision: item.revision,
      round: item.reviewRound,
      channels: channel ? [channel] : (item.reviewScope ?? item.clientReview)
    }
  ]

  return true
}

export function replyToComment(
  post: Post,
  at: string,
  channel: string,
  author: string,
  text: string,
  now: Date,
  client = false
) {
  const matches = post.comments?.filter((c) => c.at === at)
  const thread = matches?.[0]

  if (
    !thread ||
    matches?.length !== 1 ||
    thread.resolved ||
    !text.trim() ||
    text.trim().length > 4000 ||
    (thread.replies?.length ?? 0) >= 100 ||
    !post.channels.includes(channel) ||
    !thread.channels?.includes(channel)
  ) {
    return false
  }

  if (
    client &&
    (thread.private ||
      !post.reviewRound ||
      thread.round !== post.reviewRound ||
      thread.revision !== post.revision ||
      thread.channels.length !== 1)
  ) {
    return false
  }

  thread.replies = [
    ...(thread.replies ?? []),
    { author: author.slice(0, 150), text: text.trim(), at: now.toISOString() }
  ]

  return true
}

export function recordReminder(w: Organization, expected: Selection, now: Date) {
  const item = w.posts.find((p) => sameVersion(p, expected))

  if (!item || item.status !== "Approved" || !item.clientReview?.length) {
    return false
  }

  item.remindedAt = now.toISOString()

  return true
}
