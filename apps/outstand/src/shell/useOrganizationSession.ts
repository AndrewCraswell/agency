import { useEffect, useState, useSyncExternalStore } from "react"
import { organizationTransport } from "../adapters/organizationTransport"
import { OrganizationSession } from "../application/organizationSession"
import { isGuest } from "../guest/session"

function unauthorized(guest: boolean) {
  if (guest) {
    location.replace("/guest?expired")

    return
  }

  const code = location.hash.slice(1)

  if (location.pathname === "/join" && /^[a-f0-9]{64}$/.test(code)) {
    sessionStorage.setItem("invite", code)
    location.replace("/sign-in?join=1")

    return
  }

  location.replace("/sign-in")
}

function createSession() {
  const transport = organizationTransport(isGuest(), unauthorized)

  return new OrganizationSession({
    ...transport,
    async open(signal, previous, cached) {
      const state = await transport.open(signal, previous, cached)
      const workspaceId = new URLSearchParams(location.search).get("workspaceId")

      if (
        state &&
        location.pathname === "/accounts" &&
        workspaceId &&
        state.document.workspaces.some((c) => c.id === workspaceId)
      ) {
        state.document.selected = workspaceId
      }

      return state
    }
  })
}

export function useOrganizationSession() {
  const [session] = useState(createSession)
  const [attempt, setAttempt] = useState(0)
  const state = useSyncExternalStore(session.subscribe, session.snapshot, session.snapshot)
  useEffect(() => {
    const abort = new AbortController()
    void session.open(abort.signal)

    let refreshing = false

    async function refresh() {
      if (refreshing || document.hidden || !navigator.onLine) {
        return
      }

      refreshing = true

      try {
        await session.refresh(abort.signal)
      } catch {
        // A transient network failure leaves the last saved view in place until the next refresh.
      } finally {
        refreshing = false
      }
    }

    const timer = window.setInterval(refresh, 15000)
    window.addEventListener("focus", refresh)
    window.addEventListener("online", refresh)
    document.addEventListener("visibilitychange", refresh)

    return () => {
      abort.abort()
      window.clearInterval(timer)
      window.removeEventListener("focus", refresh)
      window.removeEventListener("online", refresh)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [session, attempt])

  const { change, flush, refreshAccounts, decideReview, importMetrics, prepareReports } = session

  return {
    ...state,
    reload: session.reload,
    retrySave: session.retrySave,
    snapshot: session.snapshot,
    retryOpen: () => setAttempt((n) => n + 1),
    writePost: session.writePost,
    setPreference: session.setPreference,
    selectClient: session.selectClient,
    change,
    flush,
    refreshAccounts,
    decideReview,
    importMetrics,
    prepareReports
  }
}
