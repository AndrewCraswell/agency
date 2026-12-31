import { useEffect, useState } from "react"
import { AccountChecklist } from "./AccountChecklist"
import { PortalNotice } from "./PortalNotice"
import { requestView } from "./request"
import { usePortal } from "./usePortal"

export function ClientPortal() {
  const [token, setToken] = useState<string>()
  useEffect(() => {
    document.title = "Connect your accounts | Outstand"

    function readLink() {
      setToken(window.location.hash.slice(1))
    }

    readLink()
    window.addEventListener("hashchange", readLink)

    return () => window.removeEventListener("hashchange", readLink)
  }, [])

  return token === undefined ? <PortalNotice status="loading" /> : <Portal key={token} token={token} />
}

function Portal({ token }: { token: string }) {
  const { state, refresh, renew, busy } = usePortal(token)

  if (state.status !== "ready") {
    return <PortalNotice status={state.status} busy={busy} onRetry={refresh} onRenew={renew} />
  }

  const { data } = state

  return (
    <AccountChecklist
      request={requestView(data.workspaceName, data.organizationName, data)}
      simulation={data.simulation}
      onRefresh={refresh}
      refreshing={busy}
    />
  )
}
