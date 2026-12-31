import { eligible, project, shared } from "../domain/access.ts"
import { pendingFor, remainingChannels, scheduleApproved } from "../domain/approval.ts"
import type { Identity } from "../domain/identity"
import type { Post } from "../domain/model"
import type { Organization } from "../domain/model"
import { reviewVersion } from "../domain/posts.ts"
import { reviewRevision } from "./organizationQueries.ts"
import { failure, type Snapshot, type ReviewStore, type Clock } from "./ports.ts"
import { replyToComment } from "./postTransitions.ts"
import { trackChanges, type ActivityTargets } from "./recordActivity.ts"
import { commitFor } from "./resourceChanges.ts"
import type { ReviewInput } from "./reviewInput"

export type GuestAccess = { project: (w: Organization) => Organization; session: string }

export type Reviewer = { identity: Identity; name: string; email: string; guest?: GuestAccess }

export function decisionRecord(
  post: Post,
  decision: "approve" | "request_changes",
  accepted: string[],
  remaining: string[]
) {
  let nextAction = remaining.length ? "await_reviews" : "select_time"

  if (decision === "request_changes") {
    nextAction = "revise"
  }

  if (post.status === "Scheduled") {
    nextAction = "scheduled"
  }

  return {
    id: crypto.randomUUID(),
    reviewId: post.reviewRound || post.id,
    reviewRevision: reviewRevision(post),
    decision,
    accepted,
    remaining,
    nextAction
  }
}

export function decideReview(
  state: Snapshot,
  input: ReviewInput,
  reviewer: Reviewer,
  now: Date,
  targets: ActivityTargets
) {
  const { identity: a, name, email, guest } = reviewer

  if (a.access !== "Reviewer") {
    return failure("forbidden")
  }

  const { action, revision, post, text } = input

  if (!Number.isInteger(revision) || revision < 0 || revision > state.revision) {
    return failure("conflict")
  }

  const document = structuredClone(state.document)
  const who = email.toLowerCase()
  const batch = input.batch

  if (
    batch &&
    (action !== "approve" || text || batch[0].post !== post || new Set(batch.map((v) => v.post)).size !== batch.length)
  ) {
    return failure("invalid", "Check the selected posts.")
  }

  if (action !== "approve" && !text) {
    return failure("invalid", "Write a comment first.")
  }

  const allowed = guest?.project(document).posts
  const decisions: { post: string; channels: string[] }[] = []
  const at = now.toISOString()

  for (const item of batch ?? [{ post, channels: input.channels }]) {
    const p = document.posts.find((v) => v.id === item.post && v.workspaceId === a.workspaceId && shared(v))

    if (!p || !(p.reviewEmails?.includes(who) ?? eligible(document, a.workspaceId, who))) {
      return failure("forbidden")
    }

    const granted = allowed?.find((v) => v.id === p.id)?.clientReview
    const available = pendingFor(p, who).filter((c) => !guest || granted?.includes(c))
    const channels = item.channels ?? available

    if (
      !channels.length ||
      new Set(channels).size !== channels.length ||
      channels.some((c) => !available.includes(c))
    ) {
      return failure("forbidden")
    }

    if (action !== "comment") {
      decisions.push({ post: p.id, channels })
    }

    if (input.replyTo) {
      if (
        action !== "comment" ||
        channels.length !== 1 ||
        !replyToComment(p, input.replyTo, channels[0], name, text, now, true)
      ) {
        return failure("forbidden")
      }
    } else if (text) {
      const comment = action === "changes" ? channels.join(", ") + " — " + text : text
      p.comments = [
        ...(p.comments ?? []),
        {
          author: name.slice(0, 150),
          text: comment,
          private: false,
          at,
          revision: p.revision,
          round: p.reviewRound,
          channels
        }
      ]
    }

    p.reviewScope ??= p.clientReview
    p.sharedAt ??= at

    if (action === "changes") {
      p.status = "Changes requested"
      p.delivery = {
        ...p.delivery,
        ...Object.fromEntries(
          channels.map((c) => [
            c,
            { status: "Changes requested" as const, detail: text.slice(0, 250), revision: p.revision }
          ])
        )
      }
    }

    if (action === "approve") {
      p.approvals = [
        ...(p.approvals ?? []),
        {
          name: name.slice(0, 150),
          role: "Reviewer",
          reviewer: who,
          revision: p.revision,
          member: guest ? undefined : a.user,
          versions: guest
            ? undefined
            : Object.fromEntries(channels.map((channel) => [channel, reviewVersion(p, channel)])),
          channels,
          at,
          round: p.reviewRound
        }
      ]
      p.clientReview = remainingChannels(p)

      for (const channel of channels) {
        if (p.delivery?.[channel]?.status === "Changes requested" && !p.clientReview.includes(channel)) {
          delete p.delivery[channel]
        }
      }

      Object.assign(p, scheduleApproved(document, p, now.getTime()))
    }
  }

  trackChanges(state.document, document, name, now, targets)

  return { document, decisions }
}

export class DecideReview {
  private readonly store: ReviewStore
  private readonly targets: ActivityTargets
  private readonly now: Clock

  constructor(store: ReviewStore, now: Clock, targets: ActivityTargets) {
    this.store = store
    this.now = now
    this.targets = targets
  }

  async execute(state: Snapshot, input: ReviewInput, reviewer: Reviewer) {
    const ids = input.batch?.map((item) => item.post) ?? [input.post]

    if (
      input.revision < state.revision &&
      (await this.store.postsChanged(reviewer.identity.workspaceId, ids, input.revision))
    ) {
      return failure("conflict")
    }

    const result = decideReview(state, input, reviewer, this.now(), this.targets)

    if ("failure" in result) {
      return result
    }

    const { document } = result
    const { guest, identity, name, email } = reviewer

    const batch = commitFor(state, document, input.revision, guest?.session)
    batch.reviews = result.decisions.flatMap(({ post, channels }) => {
      const row = document.posts.find((item) => item.id === post)
      const decision = input.action === "approve" ? ("approve" as const) : ("request_changes" as const)

      return row ? [{ post: row, channels, decision, actor: identity.user }] : []
    })
    const committed = await this.store.commit(batch)

    if (committed === null) {
      return failure("conflict")
    }

    return {
      revision: committed,
      document: guest ? guest.project(document) : project(document, identity, name, email)
    }
  }
}
