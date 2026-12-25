import { and, eq } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { z } from "zod"
import { hash } from "../../application/deliveryPolicy.ts"
import { deliveries, providerReceipts } from "../../db/schema.ts"
import { acceptsMessage } from "../../domain/engagement.ts"
import { platformByName } from "../../domain/model.ts"
import { accountFor } from "./accountSource.server.ts"
import { channelTransport } from "./channelTransport.ts"
import { problem, reply } from "./http.server.ts"
import { enqueue } from "./outbox.server.ts"
import { inboxPage, readInbox, type InboxPage } from "./zernioInbox.server.ts"

export function localReplyTransport(platform: string, thread: string, key: string): typeof fetch {
  return async (input, init) => {
    const path = new URL(input instanceof Request ? input.url : String(input)).pathname
    const body = JSON.parse(z.string().parse(init?.body))

    if (init?.method !== "POST" || new Headers(init.headers).get("Idempotency-Key") !== key) {
      return new Response(null, { status: 400 })
    }

    const id = "reply-" + key

    if (path === "/v2/messages" && body.conversationId === thread && body.message) {
      return Response.json({ conversationId: thread, messageId: id })
    }

    if (path === "/v2/comments/" + encodeURIComponent(thread) + "/replies" && body.text) {
      return Response.json({ id, platform, isReply: true }, { status: 201 })
    }

    return new Response(null, { status: 422 })
  }
}

function localInboxTransport(source: InboxPage, remotePost?: string): typeof fetch {
  return async (input) => {
    const { pathname, searchParams } = new URL(input instanceof Request ? input.url : String(input))

    if (searchParams.get("accountId") !== source.accountId) {
      return new Response(null, { status: 403 })
    }

    function page(rows: unknown[]) {
      const start = Number(searchParams.get("cursor") ?? 0)
      const end = start + Number(searchParams.get("limit") ?? 50)

      return Response.json({
        data: rows.slice(start, end),
        pagination: { hasMore: end < rows.length, nextCursor: end < rows.length ? String(end) : null }
      })
    }

    if (pathname === "/v2/comments" && searchParams.get("postId") === remotePost) {
      return page(source.comments)
    }

    if (pathname === "/v2/conversations") {
      return page(source.conversations)
    }

    const thread = source.conversations.find(
      (item) => pathname === "/v2/conversations/" + encodeURIComponent(item.id) + "/messages"
    )

    return thread ? page(thread.messages) : new Response(null, { status: 404 })
  }
}

export async function importInbox(request: Request, db: D1Database, organizationId: string, importedBy?: string) {
  const parsed = inboxPage.safeParse(await request.json().catch(() => null))

  if (!parsed.success) {
    return problem("Check the inbox data.", 422)
  }

  const source = parsed.data
  const { workspaceId, accountId, post } = source
  const account = await accountFor(db, organizationId, workspaceId, accountId, post)
  const platform = account && platformByName.get(account.platform)

  if (
    !platform ||
    !account ||
    !acceptsMessage(account, post ? "Comment" : "Direct message") ||
    (post ? source.conversations.length : source.comments.length)
  ) {
    return problem("Check the account and conversation type.", 422)
  }

  let remotePost

  if (post) {
    const row = await drizzle(db)
      .select({ id: providerReceipts.remoteId, platformId: providerReceipts.platformPostId })
      .from(deliveries)
      .innerJoin(
        providerReceipts,
        and(
          eq(deliveries.organizationId, providerReceipts.organizationId),
          eq(deliveries.id, providerReceipts.delivery)
        )
      )
      .where(
        and(
          eq(deliveries.organizationId, organizationId),
          eq(deliveries.workspaceId, workspaceId),
          eq(deliveries.destination, accountId),
          eq(deliveries.state, "published"),
          eq(deliveries.post, post)
        )
      )
      .get()

    if (
      !row?.platformId ||
      source.comments.some(
        (c) => !c.id.startsWith(encodeURIComponent(accountId) + ":" + encodeURIComponent(row.platformId ?? "") + ":")
      )
    ) {
      return problem("Choose a published post for this account.", 422)
    }

    remotePost = row.id
  }

  const now = new Date()
  const inbox = channelTransport("simulation", localInboxTransport(source, remotePost))

  let incoming: Awaited<ReturnType<typeof readInbox>>

  try {
    incoming = await readInbox(inbox, { workspaceId, accountId, platform, post, remotePost }, now)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return problem("Check the message text, date and sender.", 422)
    }

    throw error
  }

  if (incoming.length > 80) {
    return problem("Import up to 80 messages at a time.", 422)
  }

  const jobs = await Promise.all(
    incoming.map(async ({ event, id }, index) => {
      const key = await hash(JSON.stringify([workspaceId, accountId, event.kind, event.thread, id]))

      // Keep the key stable across pages, even when a replay includes a different set of messages.
      return enqueue(
        db,
        organizationId,
        "message",
        { ...event, importedBy },
        "message-" + key,
        now.getTime() - incoming.length + index
      )
    })
  )

  const results = jobs.length ? await db.batch(jobs) : []

  return reply({ accepted: results.filter((result) => result.meta.changes > 0).length }, 202)
}
