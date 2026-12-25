import { useEffect, useState } from "react"
import { z } from "zod"
import { useOrganization } from "../context"
import { roster, type Command, type Directory } from "../domain/identity"

const actionResult = z.object({ ok: z.boolean().optional(), link: z.url().optional() })

import { requestDirectory } from "../adapters/identity"

export function useDirectory(load = false) {
  const {
    account: { session },
    flush
  } = useOrganization()

  const [data, set] = useState<Directory>()
  const [error, fail] = useState("")
  const [busy, wait] = useState(false)
  const [link, show] = useState("")
  const [version, refresh] = useState(0)
  useEffect(() => {
    if (!session || !load) {
      return
    }

    const ctl = new AbortController()
    void requestDirectory(session, undefined, ctl.signal)
      .then((info) => {
        if (!ctl.signal.aborted) {
          set(roster.parse(info))
        }
      })
      .catch(() => {
        if (!ctl.signal.aborted) {
          fail("Couldn’t load organization members. Reload and try again.")
        }
      })

    return () => ctl.abort()
  }, [session, version, load])

  async function run(command: Command) {
    if (!session || busy || !(await flush())) {
      return false
    }

    wait(true)
    fail("")
    show("")

    try {
      const result = actionResult.parse(await requestDirectory(session, command))

      if (command.action === "accept") {
        sessionStorage.removeItem("invite")
      }

      if (["accept", "switch", "create", "transfer"].includes(command.action)) {
        location.assign(command.action === "create" ? "/setup" : "/today")
      } else {
        if (result.link) {
          show(result.link)
        }

        refresh((n) => n + 1)
      }

      return true
    } catch (err) {
      fail(err instanceof Error ? err.message : "Couldn’t update your organization.")

      return false
    } finally {
      wait(false)
    }
  }

  return { data, error, busy, link, run }
}
