import { useEffect, useState, useRef, useEffectEvent } from "react"
import { z } from "zod"
import { listConnections, changeConnection } from "../adapters/connections"
import { useOrganization } from "../context"
import { linked, answer, invitePlatforms, type ProviderAction, type RequestDetails } from "../domain/connections"
import { platformByName, platformSchema } from "../domain/model"

const empty: z.infer<typeof linked> = { accounts: [], options: [], pending: [], invites: [] }

export function useConnection(platform: string, { load = true } = {}) {
  const { account, workspace, modals, flush, refreshAccounts } = useOrganization()
  const [state, assign] = useState(empty)
  const [result, show] = useState<z.infer<typeof answer>>()
  const [error, fail] = useState("")
  const [refreshError, setRefreshError] = useState("")
  const [busy, wait] = useState(false)
  const [loaded, setLoaded] = useState(-1)
  const [refresh, update] = useState(0)
  const active = useRef<AbortController | null>(null)
  const submitting = useRef(false)
  const syncAccounts = useEffectEvent(refreshAccounts)

  function reload() {
    update((v) => v + 1)
  }

  useEffect(() => {
    if (!load || !account.connected) {
      return
    }

    window.addEventListener("focus", reload)
    window.addEventListener("outstand:requests", reload)

    return () => {
      window.removeEventListener("focus", reload)
      window.removeEventListener("outstand:requests", reload)
    }
  }, [load, account.connected])

  useEffect(() => {
    const controller = new AbortController()
    active.current = controller

    return () => controller.abort()
  }, [workspace.id])
  useEffect(() => {
    if (!load || !account.connected || busy) {
      return
    }

    const ctl = new AbortController()
    let timer: number | undefined
    void listConnections(workspace.id, account.session, ctl.signal)
      .then((value) => {
        if (ctl.signal.aborted) {
          return
        }

        setRefreshError("")
        assign(value)
        syncAccounts(workspace.id, value.accounts)

        if (value.pending.length || value.status === "awaiting_authorization") {
          timer = window.setTimeout(reload, 5000)
        }
      })
      .catch(() => {
        if (!ctl.signal.aborted) {
          setRefreshError("Couldn’t refresh accounts. Check your organization access and try again.")
        }
      })
      .finally(() => {
        if (!ctl.signal.aborted) {
          setLoaded(refresh)
        }
      })

    return () => {
      ctl.abort()
      window.clearTimeout(timer)
    }
  }, [account.connected, account.session, busy, refresh, load, workspace.id])

  async function perform(command: ProviderAction) {
    const signal = active.current?.signal

    if (submitting.current || !account.connected || signal?.aborted) {
      return
    }

    submitting.current = true
    wait(true)
    fail("")
    show(undefined)

    try {
      if (!(await flush()) || signal?.aborted) {
        return
      }

      const result = await changeConnection(workspace.id, account.session, command, signal)

      if (signal?.aborted) {
        return
      }

      if (!result.value) {
        fail(result.error)

        return
      }

      const response = result.value
      show(response)

      if (response.invite || command.action === "revoke") {
        window.dispatchEvent(new Event("outstand:requests"))
      }

      if (response.authUrl) {
        location.assign(response.authUrl)
      } else if (!load && !response.invite) {
        location.assign("/accounts?workspaceId=" + encodeURIComponent(workspace.id))
      }

      return response
    } catch {
      if (!signal?.aborted) {
        fail("Couldn’t confirm the change. Refresh before trying again.")
      }
    } finally {
      submitting.current = false

      if (!signal?.aborted) {
        wait(false)
        reload()
      }
    }
  }

  async function connect(option?: string, fields?: { account?: string; shop?: string }) {
    if (account.demo) {
      if (await flush()) {
        location.assign("/sign-in")
      }

      return
    }

    if (option && state.connection) {
      return perform({ action: "select", connection: state.connection, options: [option] })
    }

    const selected = platformSchema.safeParse(platformByName.get(platform))

    if (!selected.success) {
      return
    }

    if (
      !(await modals.confirm({
        title: "Connect " + platform + "?",
        body: "Zernio will open or create a profile for " + workspace.name + ". No posts will be sent."
      }))
    ) {
      return
    }

    return perform({ action: "connect", platform: selected.data, ...fields })
  }

  return {
    state,
    result,
    busy,
    reading: account.connected && load && loaded !== refresh,
    error: error || refreshError,
    refreshError,
    connect,
    invite: (names: string[], details: RequestDetails) =>
      perform({
        action: "invite",
        details,
        platforms: names.map((name) => invitePlatforms.parse(platformByName.get(name)))
      }),
    perform,
    reload: () => {
      fail("")
      setRefreshError("")
      reload()
    },
    enabled: platformByName.has(platform) && (account.demo || account.connected)
  }
}
