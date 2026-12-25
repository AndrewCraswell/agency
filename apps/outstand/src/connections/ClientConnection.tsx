import { useOrganization } from "../context"
import { AccountChecklist } from "./AccountChecklist"
import { InvitationPreview } from "./InvitationPreview"
import { PortalNotice } from "./PortalNotice"
import { requestView, previewRequest, sampleProgress } from "./request"
import { useConnection } from "./useConnection"

export function ClientConnection() {
  const { data, workspace, id, go, account } = useOrganization()
  const expired = id === "11.12"
  const { state, reading, error, reload } = useConnection("", { load: !expired && id !== "11.07" })

  if (expired) {
    return (
      <PortalNotice
        status="expired"
        onRenew={() => go("11.05")}
        preview={
          account.demo
            ? {
                workspaceName: workspace.name,
                organizationName: data.name,
                rows: sampleProgress(data, workspace.id).rows.map((row) => ({ ...row, name: row.account }))
              }
            : undefined
        }
      />
    )
  }

  if (id === "11.07") {
    return <InvitationPreview key={workspace.id} workspaceId={workspace.id} />
  }

  if (reading) {
    return <PortalNotice status="loading" />
  }

  if (error || state.warning) {
    return <PortalNotice status="error" onRetry={reload} />
  }

  const requestId = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("request")
  const active = state.invites.find((item) => (requestId ? item.id === requestId : item.status === "pending"))

  if (requestId && !active) {
    return <PortalNotice status="unavailable" />
  }

  if (active?.status === "expired") {
    return (
      <PortalNotice
        status="expired"
        onRenew={() => go("11.05")}
        preview={
          account.demo
            ? {
                workspaceName: workspace.name,
                organizationName: data.name,
                rows: sampleProgress(data, workspace.id).rows
              }
            : undefined
        }
      />
    )
  }

  if (active?.status === "revoked" || active?.status === "revoking") {
    return <PortalNotice status="unavailable" />
  }

  if (account.demo && !active) {
    const preview = previewRequest(data, workspace)
    const partial = id === "11.10" || id === "11.09"
    const completed = sampleProgress(data, workspace.id).rows.filter((row) => row.connected)

    const rows = preview.rows.map((row) => {
      const saved = completed.find((step) => step.platform === row.platform)

      if (id === "11.11" || (partial && saved)) {
        return { ...row, connected: true, name: saved?.account ?? workspace.name }
      }

      return row
    })

    const connecting = partial && completed.length ? rows.find((row) => !row.connected)?.platform : undefined

    return <AccountChecklist key={id + workspace.id} request={{ ...preview, rows }} preview connecting={connecting} />
  }

  const request = active ? requestView(workspace.name, data.name, active) : previewRequest(data, workspace)

  return (
    <AccountChecklist
      request={request}
      onPreview={() => {
        if (active?.inviteUrl) {
          location.assign(active.inviteUrl)
        } else {
          go("11.02")
        }
      }}
    />
  )
}
