import { deliveryMethods, enabled } from "../domain/activity.ts"
import { currentVotes, nextReminder, reviewChannels } from "../domain/approval.ts"
import { readSteps } from "../domain/approvalSteps.ts"
import type { Organization, Post } from "../domain/model"
import { replyRuleKey } from "../domain/replyRules.ts"

export type ActivityTargets = Record<
  "review" | "post" | "planner" | "inbox" | "workspace" | "media" | "reports" | "accounts" | "settings",
  string
>

type Entry = NonNullable<Organization["audit"]>[number]

type Notice = { event: string; kind: string; action: string; thread?: string }

type Change = Pick<Entry, "workspaceId" | "action" | "target" | "detail" | "post">

export function record(w: Organization, actor: string, change: Change, notice: Notice | undefined, at: string) {
  const delivery = notice
    ? deliveryMethods.filter(
        (m) =>
          enabled(w.preferences, change.workspaceId, notice.event, m) &&
          (m !== "Email" || w.preferences.digest !== "Off")
      )
    : []

  const entry: Entry = {
    ...change,
    actor: actor.slice(0, 250),
    at,
    id: crypto.randomUUID(),
    event: notice?.event,
    delivery
  }

  w.audit = [entry, ...(w.audit ?? [])].slice(0, 500)

  if (notice && delivery.includes("In app")) {
    w.alerts.unshift({
      id: entry.id,
      title: (actor + " " + change.detail).slice(0, 150),
      workspaceId: change.workspaceId,
      at,
      time: "Just now",
      destination: change.target,
      post: change.post,
      thread: notice.thread,
      action: notice.action,
      kind: notice.kind,
      read: false
    })
    w.alerts = w.alerts.slice(0, 300)
  }
}

const request = { event: "Approval requests", kind: "Approvals", action: "Review" }
const decision = { event: "Changes and approvals", kind: "Feedback", action: "View post" }

function postChanges(
  w: Organization,
  actor: string,
  p: Post,
  old: Post | undefined,
  at: string,
  targets: ActivityTargets,
  accounts: Organization["accounts"]
) {
  const item = { workspaceId: p.workspaceId, post: p.id, target: targets.review }

  function log(detail: string, notice?: Notice, action = "Approvals", target = item.target) {
    record(w, actor, { ...item, action, detail, target }, notice, at)
  }

  const version = p.title + " (v" + p.revision + ")"

  if (replyRuleKey(p.variants) !== replyRuleKey(old?.variants ?? {})) {
    const action =
      p.variants.auto === "on"
        ? "configured " + (p.variants.replyType ?? "Fixed reply").toLowerCase() + " automation for "
        : "disabled auto-replies on "

    log(action + version, undefined, "Inbox", targets.inbox)
  }

  if (!old) {
    log("created " + version, undefined, "Planning", targets.post)
  } else if (p.revision !== old.revision) {
    log("edited " + version, undefined, "Planning", targets.post)
  }

  if (old?.reviewRound === p.reviewRound) {
    for (const [index, stage] of (p.steps ?? []).entries()) {
      if (stage.votes.length > (old?.steps?.[index]?.votes.length ?? 0)) {
        log("approved " + stage.name + " for " + version, decision)
      }
    }

    for (const [index, thread] of (p.comments ?? []).entries()) {
      if ((thread.replies?.length ?? 0) > (old?.comments?.[index]?.replies?.length ?? 0)) {
        log("replied to feedback on " + version, undefined, "Comments")
      }
    }
  }

  if (p.remindedAt && p.remindedAt !== old?.remindedAt) {
    log("prepared a reminder for " + version, request)
  }

  if (p.reviewBy !== old?.reviewBy) {
    log(
      p.reviewBy
        ? "set the review deadline for " + version + " to " + p.reviewBy
        : "cleared the review deadline for " + version
    )
  }

  const votes = currentVotes(p).slice(old && old.reviewRound === p.reviewRound ? currentVotes(old).length : 0)

  for (const vote of votes) {
    log("approved " + version + " on " + vote.channels?.join(", "), decision)
  }

  if (old?.status !== p.status || old?.reviewRound !== p.reviewRound) {
    if (p.reviewRound !== old?.reviewRound && p.reviewRound) {
      const expected = reviewChannels({ ...w, accounts }, p)
      const scope = p.reviewScope ?? p.clientReview ?? []

      if (p.skippedSteps?.length) {
        const steps = readSteps(w.preferences[p.workspaceId + "approvalSteps"])

        for (const i of p.skippedSteps) {
          log("skipped " + steps[i]?.name + " for " + version + ". Reason given by the admin — " + p.reviewException)
        }
      }

      if (p.skipInternalReview) {
        log("skipped internal review for " + version + ". Reason given by the admin — " + p.reviewException)
      }

      if (p.reviewMembersOnly) {
        log("restricted review of " + version + " to workspace members")
      }

      if (scope.length !== expected.length || scope.some((c) => !expected.includes(c))) {
        log(
          "changed the review scope for " +
            version +
            " from " +
            (expected.join(", ") || "none") +
            " to " +
            (scope.join(", ") || "none") +
            (p.reviewException ? ". Reason given by the admin — " + p.reviewException : "")
        )
      }
    }

    if (p.status === "In review") {
      log("requested review of " + version, request)
    }

    if (p.status === "Approved" && p.clientReview?.length && !votes.length) {
      log("requested client approval for " + version, request)
    }

    if (p.status === "Approved" && !p.clientReview?.length && !votes.length) {
      log("approved " + version, decision)
    }

    if (p.status === "Changes requested") {
      log("requested changes to " + version, decision)
    }

    if (p.status === "Scheduled" || p.status === "On hold" || p.status === "Published") {
      log(
        (p.status === "On hold" ? "paused" : p.status.toLowerCase()) +
          " " +
          version +
          (p.date ? " for " + p.date.replace("T", " ") : ""),
        p.status === "Published" ? { event: "Publishing results", kind: "Published", action: "View post" } : undefined,
        "Publishing",
        targets.post
      )
    }

    if (p.status === "Draft" && old) {
      log("returned " + version + " to drafts", undefined, "Planning", targets.post)
    }
  }

  if (old && old.date !== p.date && p.status === old.status) {
    log(
      "moved " + p.title + " from " + (old.date || "unscheduled") + " to " + (p.date || "unscheduled"),
      undefined,
      "Planning",
      targets.post
    )
  }

  if (old && JSON.stringify(p.labels) !== JSON.stringify(old.labels)) {
    log("changed labels on " + p.title + " to " + (p.labels?.join(", ") || "none"), undefined, "Planning", targets.post)
  }

  if (old && JSON.stringify(p.accountIds) !== JSON.stringify(old.accountIds)) {
    log("changed destinations for " + p.title, undefined, "Planning", targets.post)
  }

  for (const c of (p.comments ?? []).slice(old?.comments?.length ?? 0)) {
    const mention = /(^|\s)@\S+/.test(c.text)
    log(
      (mention ? "mentioned someone in " : "commented on ") + version,
      { event: "Comments and mentions", kind: mention ? "Mentions" : "Feedback", action: "View comment" },
      "Comments"
    )
  }

  if (old && p.notes.length !== old.notes.length) {
    log("updated notes on " + version, undefined, "Comments")
  }
}

function different<T>(a: T | undefined, b: T) {
  return JSON.stringify(a) !== JSON.stringify(b)
}

export function trackChanges(
  before: Organization,
  w: Organization,
  actor: string,
  now: Date,
  targets: ActivityTargets,
  accounts = w.accounts
) {
  const at = now.toISOString()
  w.audit = before.audit
  const read = new Set(w.alerts.filter((a) => a.read).map((a) => a.id))
  w.alerts = before.alerts.map((a) => (read.has(a.id) ? { ...a, read: true } : a))
  const prior = new Map(before.posts.map((p) => [p.id, p]))

  for (const p of w.posts) {
    const old = prior.get(p.id)

    if (different(old, p)) {
      postChanges(w, actor, p, old, at, targets, accounts)
    }

    prior.delete(p.id)
  }

  for (const p of prior.values()) {
    record(
      w,
      actor,
      { workspaceId: p.workspaceId, action: "Planning", detail: "deleted " + p.title, target: targets.planner },
      undefined,
      at
    )
  }

  for (const t of w.conversations) {
    const old = before.conversations.find((v) => v.id === t.id)

    if (!different(old, t)) {
      continue
    }

    const incoming =
      !old ||
      ((t.followUps?.length ?? 0) > (old.followUps?.length ?? 0) && t.followUps?.at(-1)?.direction !== "outbound")

    let detail = "updated the conversation with " + t.name

    if (t.autoReply && t.autoReply.state !== old?.autoReply?.state) {
      const rule = t.autoReply

      const description =
        rule.mode.toLowerCase() +
        " reply to " +
        t.name +
        " (v" +
        rule.revision +
        ", " +
        rule.matched.toLowerCase() +
        ")"

      const action = {
        Review: "requested review of a ",
        Automatic: "queued an automatic ",
        Approved: "approved a ",
        Sent: "delivered a simulated ",
        Failed: "couldn’t deliver a simulated ",
        Dismissed: "dismissed a "
      }[rule.state]

      record(
        w,
        actor,
        {
          workspaceId: t.workspaceId,
          action: "Inbox",
          detail: action + description,
          target: targets.inbox,
          post: t.post
        },
        undefined,
        at
      )

      if (!incoming) {
        continue
      }
    }

    if (incoming) {
      detail = "received a message from " + t.name
    } else if (old.state !== t.state) {
      detail = "moved " + t.name + " to " + t.state
    }

    record(
      w,
      actor,
      { workspaceId: t.workspaceId, action: "Inbox", detail, target: targets.inbox },
      incoming ? { event: "New messages", kind: "Inbox", action: "Open inbox", thread: t.id } : undefined,
      at
    )
  }

  for (const [key, action, target] of [
    ["workspaces", "Workspaces", targets.workspace],
    ["media", "Media", targets.media],
    ["reports", "Reports", targets.reports],
    ["accounts", "Accounts", targets.accounts]
  ] as const) {
    const previous = new Map<string, Organization[typeof key][number]>(before[key].map((row) => [row.id, row]))

    for (const row of w[key]) {
      const old = previous.get(row.id)
      previous.delete(row.id)

      if (!different(old, row)) {
        continue
      }

      const operation = old ? "updated " : "added "
      const disconnected = "state" in row && /expired|disconnect|reconnect/i.test(row.state)
      record(
        w,
        actor,
        {
          workspaceId: "workspaceId" in row ? row.workspaceId : row.id,
          action,
          target,
          detail: (disconnected ? "disconnected " : operation) + ("title" in row ? row.title : row.name)
        },
        disconnected ? { event: "Disconnected accounts", kind: "Accounts", action: "Reconnect" } : undefined,
        at
      )
    }

    for (const row of before[key]) {
      if (previous.has(row.id)) {
        record(
          w,
          actor,
          {
            workspaceId: "workspaceId" in row ? row.workspaceId : row.id,
            action,
            target,
            detail: "removed " + ("title" in row ? row.title : row.name)
          },
          undefined,
          at
        )
      }
    }
  }

  const keys = Object.keys(w.preferences).filter(
    (k) =>
      w.preferences[k] !== before.preferences[k] &&
      (/^notify-|^digest$|^paused-/.test(k) || w.workspaces.some((c) => k.startsWith(c.id)))
  )

  if (keys.length || before.name !== w.name || before.displayName !== w.displayName) {
    const workspaceId = w.workspaces.find((c) => keys.some((k) => k.includes(c.id)))?.id ?? ""
    let topic = keys.length ? "workspace" : "organization"

    if (keys.some((k) => k.startsWith("paused-"))) {
      topic = "publishing"
    }

    if (keys.some((k) => k.startsWith("notify-") || k === "digest")) {
      topic = "notification"
    }

    record(
      w,
      actor,
      {
        workspaceId,
        action: "Organization changes",
        detail: "updated " + topic + " settings",
        target: targets.settings
      },
      undefined,
      at
    )
  }
}

export function dueReminders(w: Organization, now: Date) {
  return w.posts.filter((p) => (nextReminder(p, w) ?? Infinity) <= now.getTime())
}
