import { useEffect, useState } from "react"
import { fetchPortal, type PortalState } from "../adapters/connections"

export function usePortal(token: string) {
  const [state, setState] = useState<PortalState>({ status: "loading" })
  const [busy, setBusy] = useState(false)
  const [action, run] = useState({ renew: false })
  useEffect(() => {
    const controller = new AbortController()
    let timer: number | undefined
    let loading = false

    function scheduleExpiry(expires: number) {
      const remaining = expires - Date.now()

      if (remaining <= 0) {
        setState({ status: "expired" })
        controller.abort()
        setBusy(false)

        return
      }

      // Browser timers accept delays up to a signed 32-bit integer.
      timer = window.setTimeout(() => scheduleExpiry(expires), Math.min(remaining, 2_147_483_647))
    }

    async function load(renew: boolean) {
      if (loading) {
        return
      }

      loading = true
      setBusy(true)

      try {
        const next = await fetchPortal(token, renew, controller.signal)

        if (controller.signal.aborted) {
          return
        }

        window.clearTimeout(timer)

        setState(next)

        if (next.status === "ready") {
          scheduleExpiry(Date.parse(next.data.expiresAt))
        }
      } catch {
        if (!controller.signal.aborted) {
          setState({ status: renew ? "renewalError" : "error" })
        }
      } finally {
        loading = false

        if (!controller.signal.aborted) {
          setBusy(false)
        }
      }
    }

    function onFocus() {
      if (!controller.signal.aborted) {
        void load(false)
      }
    }

    void load(action.renew)
    window.addEventListener("focus", onFocus)

    return () => {
      controller.abort()
      window.clearTimeout(timer)
      window.removeEventListener("focus", onFocus)
    }
  }, [token, action])

  return { state, busy, refresh: () => run({ renew: false }), renew: () => run({ renew: true }) }
}
