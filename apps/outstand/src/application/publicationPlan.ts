import type { z } from "zod"
import { channelVersion, reviewers } from "../domain/approval.ts"
import { workspaceZone, scheduleInstant } from "../domain/clock.ts"
import type { Organization } from "../domain/model"
import { destinationError } from "../domain/posts.ts"
import { matchesAccount } from "../domain/scheduling.ts"
import { decisionRecord, decideReview, type Reviewer } from "./decideReview.ts"
import {
  decisionInput,
  destinations,
  eligibleToSend,
  resolveInstant,
  versionFor,
  type Slot,
  type Target
} from "./deliveryPolicy.ts"
import { reviewRevision } from "./organizationQueries.ts"
import type { Snapshot } from "./ports"
import type { ActivityTargets } from "./recordActivity"
import { commitFor } from "./resourceChanges.ts"

export async function resolveDestination(view: Organization, postId: string, target: Target, now: number) {
  const post = view.posts.find((p) => p.id === postId)
  const account = view.accounts.find((a) => a.id === target.destinationId && a.workspaceId === post?.workspaceId)

  if (!post || !account || !matchesAccount(post, account, view.accounts)) {
    return
  }

  if (
    destinationError(post, account.platform) ||
    !eligibleToSend(post, account, now) ||
    view.preferences["paused-" + post.workspaceId] === "yes"
  ) {
    return
  }

  if ((await versionFor(post, account)).contentVersion !== target.contentVersion) {
    return
  }

  return { post, account, content: channelVersion(post, account.platform) }
}

export async function planReservations(view: Organization, slots: Slot[], now: number) {
  const reservations = []

  for (const slot of slots) {
    const instant = resolveInstant(slot)

    if (!instant || instant <= now) {
      return
    }

    const row = await resolveDestination(view, slot.postId, slot.target, now)

    if (
      !row ||
      view.posts.some(
        (p) =>
          p.id !== slot.postId &&
          p.status === "Scheduled" &&
          scheduleInstant(p.date, workspaceZone(view.preferences, p.workspaceId)) === instant &&
          matchesAccount(p, row.account, view.accounts)
      )
    ) {
      return
    }

    reservations.push({ id: crypto.randomUUID(), slot, instant: new Date(instant).toISOString() })
  }

  return reservations
}

export async function planDecision(
  state: Snapshot,
  view: Organization,
  reviewId: string,
  input: z.infer<ReturnType<typeof z.json>>,
  reviewer: Reviewer | undefined,
  now: Date,
  targets: ActivityTargets
) {
  const parsed = decisionInput.safeParse(input)

  if (!parsed.success) {
    return "invalid"
  }

  const data = parsed.data
  const p = state.document.posts.find((row) => (row.reviewRound || row.id) === reviewId)
  const visible = view.posts.find((row) => row.id === p?.id)

  if (!p || !visible) {
    return "missing"
  }

  if (reviewRevision(p) !== data.expectedReviewRevision) {
    return "conflict"
  }

  const offered = await destinations(p, view.accounts, visible.channels)
  const selected = new Set(data.targets.map((t) => t.destinationId))

  if (
    data.targets.some(
      (t) => !offered.some((s) => s.destinationId === t.destinationId && s.contentVersion === t.contentVersion)
    )
  ) {
    return "conflict"
  }

  const accounts = view.accounts.filter((a) => offered.some((t) => t.destinationId === a.id))
  const channels = accounts.filter((a) => selected.has(a.id)).map((a) => a.platform)

  // Organization votes apply to a whole platform. Never approve an unselected sibling account.
  if (accounts.some((a) => channels.includes(a.platform) && !selected.has(a.id))) {
    return "conflict"
  }

  const actor = reviewer ?? {
    identity: {
      access: "Reviewer",
      role: "Member",
      workspaceId: p.workspaceId,
      name: "Sample",
      organizationId: "sample",
      user: "sample"
    },
    name: "Sample reviewer",
    email: p.reviewEmails?.[0] ?? reviewers(view, p.workspaceId)[0] ?? "reviewer@example.test"
  }

  const vote = decideReview(
    state,
    {
      revision: state.revision,
      action: data.decision === "approve" ? "approve" : "changes",
      post: p.id,
      channels: [...new Set(channels)],
      text: data.comment ?? ""
    },
    actor,
    now,
    targets
  )

  if ("failure" in vote) {
    return vote.failure
  }

  const result = vote.document.posts.find((row) => row.id === p.id)

  if (!result) {
    return "missing"
  }

  const remaining = accounts.filter((a) => result.clientReview?.includes(a.platform)).map((a) => a.id)
  const receipt = decisionRecord(result, data.decision, [...selected], remaining)

  return { workspaceId: p.workspaceId, receipt, batch: commitFor(state, vote.document) }
}
