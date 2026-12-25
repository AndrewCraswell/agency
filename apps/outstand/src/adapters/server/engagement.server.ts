import { and, eq, sql } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { z } from "zod"
import { hash } from "../../application/deliveryPolicy.ts"
import { trackChanges } from "../../application/recordActivity.ts"
import { applyReplyRule, canDeliverAutomatic } from "../../application/replySuggestions.ts"
import { commitFor } from "../../application/resourceChanges.ts"
import { organizationMembers, workspaceGrants, inboxSources, inboxReceipts } from "../../db/schema.ts"
import { acceptsMessage, receive, settleReply, incoming } from "../../domain/engagement.ts"
import { platformByName } from "../../domain/model.ts"
import { activityTargets } from "../activityTargets.ts"
import { accountFor } from "./accountSource.server.ts"
import { channelTransport, ProviderError } from "./channelTransport.ts"
import { localReplyTransport } from "./localInbox.server.ts"
import { organizationRepository } from "./organizationRepository.server.ts"
import { enqueue } from "./outbox.server.ts"
import { prepared } from "./prepared.server.ts"
import { resourceStatements, guard } from "./transactions.server.ts"
import { sendReply } from "./zernioInbox.server.ts"

const replyJob = z.object({ id: z.string(), thread: z.string(), actor: z.string(), workspaceId: z.string() })
const messageJob = incoming.extend({ importedBy: z.string().min(1).optional() })

export async function conversationEvent(
  db: D1Database,
  organizationId: string,
  topic: string,
  payload: string,
  now: Date
) {
  const event = topic === "inbox.reply" ? replyJob.parse(JSON.parse(payload)) : messageJob.parse(JSON.parse(payload))
  const { workspaceId } = event

  const state = await organizationRepository(db, organizationId, undefined, {
    workspaceId,
    selected: ["conversations", "alerts", "posts", "workspaces"],
    resource: "conversations"
  }).open("", false)

  const next = structuredClone(state.document)
  const guards: D1PreparedStatement[] = []
  const orm = drizzle(db)

  if ("actor" in event) {
    const chat = next.conversations.find((c) => c.id === event.thread)

    if (!chat?.accountId || chat.pendingReply?.state !== "Queued" || chat.pendingReply.id !== event.id) {
      return []
    }

    const account = await accountFor(db, organizationId, workspaceId, chat.accountId, chat.post)

    const permission = sql`exists(select 1 from ${organizationMembers} m where m.organization_id=${organizationId} and m.user_id=${event.actor}
      and (m.role in ('Owner','Admin') or exists(select 1 from ${workspaceGrants} g where g.organization_id=m.organization_id and g.user_id=m.user_id and g.workspace_id=${workspaceId} and g.role in ('Admin','Editor'))))`

    const user = await drizzle(db).get<{ allowed: number }>(sql`select ${permission} as allowed`)

    const source = await orm
      .select()
      .from(inboxSources)
      .where(
        and(
          eq(inboxSources.organizationId, organizationId),
          eq(inboxSources.workspaceId, workspaceId),
          eq(inboxSources.accountId, chat.accountId),
          eq(inboxSources.thread, chat.id),
          eq(inboxSources.kind, chat.kind)
        )
      )
      .get()

    const platform = account && platformByName.get(account.platform)
    let success = false

    if (
      user?.allowed &&
      source &&
      account &&
      platform &&
      canDeliverAutomatic(next, chat) &&
      acceptsMessage(account, chat.kind) &&
      (!account.expiresAt || Date.parse(account.expiresAt) > now.getTime())
    ) {
      const api = channelTransport("simulation", localReplyTransport(platform, source.remoteId, event.id))

      try {
        const remoteId = await sendReply(api, { ...source, platform }, chat.pendingReply.body, event.id)
        guards.push(
          prepared(
            db,
            orm
              .insert(inboxReceipts)
              .values({ organizationId, thread: chat.id, id: event.id, remoteId, created: now.getTime() })
          )
        )
        success = true
      } catch (error) {
        if (!(error instanceof ProviderError) || error.status >= 500 || error.status === 429 || error.status === 409) {
          throw error
        }
      }
    }

    if (!settleReply(chat, event.id, success, now)) {
      return []
    }

    if (success) {
      guards.push(guard(db, permission))
    }
  } else {
    const account = await accountFor(db, organizationId, workspaceId, event.accountId, event.post)
    const id = await hash(JSON.stringify([workspaceId, event.accountId, event.kind, event.thread]))

    if (!account || !receive(next, account, event, id)) {
      return []
    }

    const chat = next.conversations.find((item) => item.id === id)
    const post = next.posts.find((item) => item.id === event.post)

    if (chat && post) {
      applyReplyRule(next, chat, post, !!event.importedBy)
    }

    guards.push(
      prepared(
        db,
        orm
          .insert(inboxSources)
          .values({
            organizationId,
            workspaceId,
            thread: id,
            accountId: account.id,
            remoteId: event.thread,
            kind: event.kind
          })
          .onConflictDoNothing()
      )
    )
  }

  trackChanges(state.document, next, "Outstand", now, activityTargets)

  const batch = commitFor(state, next)

  if ("importedBy" in event && event.importedBy) {
    for (const reply of batch.replies ?? []) {
      guards.push(enqueue(db, organizationId, "inbox.reply", { ...reply, actor: event.importedBy }, reply.id))
    }
  }

  const post = "actor" in event ? next.conversations.find((chat) => chat.id === event.thread)?.post : event.post

  if (post) {
    batch.checks.push(
      { kind: "posts", id: post },
      { kind: "workspaces", id: workspaceId },
      { kind: "preferences", id: workspaceId + "Review suggested auto-replies" }
    )
  }

  return [...guards, ...resourceStatements(db, organizationId, batch)]
}
