import { actionSchema, invitePlatforms, platformName, type Invitation, type Portal } from "../domain/connections.ts"
import { channels, platformByName, type Organization } from "../domain/model.ts"

export function validStoreDomain(shop: string) {
  return actionSchema.safeParse({ action: "connect", platform: "shopify", shop }).success
}

export function accountType(platform: string) {
  switch (platform) {
    case "Google Business":
      return "Business location"
    case "Instagram":
      return "Business or creator account"
    case "Facebook":
      return "Page"
    case "LinkedIn":
      return "Company page"
    case "TikTok":
      return "Business account"
    case "YouTube":
      return "Channel"
    default:
      return "Account"
  }
}

export type ConnectionRequest = {
  workspaceName: string
  organizationName: string
  sender?: string
  message?: string
  recipient?: string
  expiresAt?: string
  rows: { platform: string; connected: boolean; name?: string; url?: string }[]
}

export function requestView(
  workspaceName: string,
  organizationName: string,
  request: Portal | Invitation
): ConnectionRequest {
  return {
    workspaceName,
    organizationName,
    sender: request.sender,
    message: request.message,
    recipient: "recipient" in request ? request.recipient : undefined,
    expiresAt: request.expiresAt,
    rows: request.steps.map((step) => ({ ...step, platform: platformName(step.platform) }))
  }
}

export function expiryDate(value: string) {
  return new Date(value).toLocaleDateString("en-US", { month: "short", day: "numeric" })
}

export function invitationSubject(workspaceName: string, organizationName: string) {
  return (
    "Connect " + workspaceName + "’s accounts" + (organizationName === workspaceName ? "" : " for " + organizationName)
  )
}

export function invitationPath(id: string) {
  return "/accounts/client-connection-email?request=" + encodeURIComponent(id)
}

export function previewRequest(data: Organization, workspace: Organization["workspaces"][number]): ConnectionRequest {
  const platforms = [...new Set(requestedAccounts(data, workspace.id).filter(canRequest))]

  return {
    workspaceName: workspace.name,
    organizationName: data.name,
    sender: data.displayName,
    recipient: data.preferences["connectEmail-" + workspace.id],
    message: data.preferences["message-" + workspace.id],
    rows: platforms.map((platform) => {
      const connected = data.accounts.find(
        (a) => a.workspaceId === workspace.id && a.platform === platform && a.state === "Connected"
      )

      return { platform, connected: !!connected, name: connected?.name }
    })
  }
}

export function canRequest(name: string) {
  return invitePlatforms.safeParse(platformByName.get(name)).success
}

export function requestedAccounts(w: Organization, workspaceId: string) {
  const stored = w.preferences["request-" + workspaceId]

  if (stored !== undefined) {
    return stored.split(",").filter((c) => platformByName.has(c))
  }

  return w.accounts
    .filter((a) => a.workspaceId === workspaceId && platformByName.has(a.platform))
    .map((a) => a.platform)
}

export function matchingRequest(invites: Invitation[], platforms: string[]) {
  const chosen = new Set(platforms)

  if (!chosen.size) {
    return undefined
  }

  return invites.find((invite): invite is Invitation & { inviteUrl: string } => {
    if (invite.status !== "pending" || !invite.inviteUrl) {
      return false
    }

    const pending = invite.steps.filter((step) => !step.connected)

    return pending.length === chosen.size && pending.every((step) => chosen.has(platformName(step.platform)))
  })
}

export function accountChoices(data: Organization, workspaceId: string) {
  const connected = new Set(
    data.accounts.filter((a) => a.workspaceId === workspaceId && a.state === "Connected").map((a) => a.platform)
  )

  const remaining = [...new Set(requestedAccounts(data, workspaceId))].filter(
    (name) => channels.includes(name) && !connected.has(name)
  )

  return { connected, remaining, requestable: remaining.filter(canRequest) }
}

export function sampleProgress(data: Organization, workspaceId: string) {
  const recipient = data.preferences["connectEmail-" + workspaceId]
  const name = data.preferences["requestName-" + workspaceId]
  const connected = data.preferences["requestPreview-" + workspaceId]?.split(",") ?? []

  const rows = requestedAccounts(data, workspaceId)
    .filter((platform) => channels.includes(platform))
    .map((platform) => {
      const account = data.accounts.find((a) => a.workspaceId === workspaceId && a.platform === platform)

      return {
        platform,
        connected: account?.state === "Connected" || connected.includes(platform),
        account: account?.name
      }
    })

  return { name, recipient, rows, total: rows.filter((r) => r.connected).length }
}
