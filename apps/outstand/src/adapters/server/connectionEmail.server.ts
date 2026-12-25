import { and, eq, gt, isNull, ne } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import { renderInvitation } from "../../connections/ConnectionEmail.server"
import { previewRequest, requestView } from "../../connections/request"
import { channelLinks, connectionEmails, connectionPortals as portalsTable } from "../../db/schema.ts"
import { emailCommand, type EmailPreview, type Invitation } from "../../domain/connections"
import type { Organization } from "../../domain/model"
import type { Bindings } from "./auth.server"
import { channelTransport } from "./channelTransport"
import { connectionPortals } from "./connectionPortals.server"
import { forbidden, problem, reply } from "./http.server"
import { sendMail } from "./mail.server"
import { providerTransport } from "./simulation.server.ts"

function disabledReason(env: Bindings, origin: string, invite?: Invitation) {
  if (!invite) {
    return "This is a preview. Create a private link in Accounts before sending."
  }

  if (env.simulation) {
    return
  }

  const url = new URL(origin)

  if (
    url.protocol !== "https:" ||
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    env.BETTER_AUTH_URL !== origin
  ) {
    return "This link only works locally. Use the public Outstand site to email a client."
  }

  if (!env.RESEND_API_KEY || !env.MAIL_FROM) {
    return "Email is unavailable. Configure the sender or copy the private link in Accounts."
  }
}

async function versionOf(from: string | undefined, invite: Invitation | undefined, subject: string, html: string) {
  const data = JSON.stringify([from, invite?.id, invite?.sentAt, subject, html])
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(data))

  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
}

export async function connectionEmail(
  request: Request,
  organizationId: string,
  env: Bindings,
  organization: Organization,
  demo: boolean,
  send: typeof fetch = fetch
) {
  const parsed = emailCommand.safeParse(await request.json().catch(() => null))

  if (!parsed.success) {
    return problem("Check the recipient and invitation.")
  }

  const command = parsed.data
  const workspace = organization.workspaces.find((item) => item.id === command.workspaceId)

  if (!workspace || (demo && (command.action === "send" || command.invite))) {
    return forbidden()
  }

  const origin = new URL(request.url).origin
  const { DB: db } = env
  let active: Invitation | undefined

  try {
    if (!demo && env.ZERNIO_API_KEY) {
      const profile = await drizzle(db)
        .select({ profile: channelLinks.profile })
        .from(channelLinks)
        .where(and(eq(channelLinks.organizationId, organizationId), eq(channelLinks.workspaceId, workspace.id)))
        .get()

      if (profile) {
        const portals = connectionPortals(env, channelTransport(env.ZERNIO_API_KEY, providerTransport(env, send)), {
          organizationId,
          workspaceId: workspace.id,
          profileId: profile.profile,
          origin
        })

        const invites = await portals.list()
        active = invites.find((item) => item.status === "pending" && (!command.invite || item.id === command.invite))
      }
    }

    if (command.invite && !active?.inviteUrl) {
      return problem("This request is no longer pending. Check Accounts for the latest status.", 409)
    }

    const view = active
      ? requestView(workspace.name, organization.name, active)
      : previewRequest(organization, workspace)

    const link = active?.inviteUrl ?? origin + "/accounts/client-account-checklist"

    const email = await renderInvitation({
      request: view,
      link,
      reminder: !!active?.sentAt,
      timeZone: command.timeZone
    })

    const from = env.MAIL_FROM
    const unavailable = disabledReason(env, origin, active)
    const version = await versionOf(from, active, email.subject, email.html)

    if (command.action === "preview") {
      return reply({
        from,
        recipient: view.recipient,
        invite: active?.id,
        subject: email.subject,
        html: email.html,
        version,
        unavailable,
        sentAt: active?.sentAt
      } satisfies EmailPreview)
    }

    if (unavailable || !active) {
      return problem(unavailable ?? "Email is unavailable.", 503)
    }

    if (command.version !== version) {
      return problem("This invitation changed. Refresh the preview before sending.", 409)
    }

    const orm = drizzle(db)

    const valid = await orm
      .select({ id: portalsTable.id })
      .from(portalsTable)
      .where(
        and(
          eq(portalsTable.id, active.id),
          eq(portalsTable.organizationId, organizationId),
          eq(portalsTable.workspaceId, workspace.id),
          isNull(portalsTable.revoked),
          gt(portalsTable.expires, Date.now())
        )
      )
      .get()

    if (!valid) {
      return problem("This link is no longer available. Check Accounts for the latest status.", 409)
    }

    const { recipient } = command
    const key = "connection/" + active.id + "/" + (active.sentAt ?? "first")
    const providerId = await sendMail(env, { ...email, to: recipient, key }, send)
    const accepted = Date.now()
    const emailRecord = { recipient, accepted, providerId }
    const insert = orm.insert(connectionEmails).values({ portal: active.id, ...emailRecord })

    if (active.sentAt) {
      await insert.onConflictDoUpdate({
        target: connectionEmails.portal,
        set: emailRecord,
        setWhere: and(
          eq(connectionEmails.accepted, Date.parse(active.sentAt)),
          ne(connectionEmails.providerId, providerId)
        )
      })
    } else {
      await insert.onConflictDoNothing()
    }

    return reply({ recipient, sentAt: new Date(accepted).toISOString() })
  } catch {
    return problem(
      command.action === "preview"
        ? "Couldn’t load the invitation. Try again."
        : "Couldn’t confirm the send. Refresh the invitation before trying again.",
      502
    )
  }
}
