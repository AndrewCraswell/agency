import { useState } from "react"
import { z } from "zod"
import { organizationHeaders, postJson } from "../adapters/httpClient"
import { connected, hash } from "../application/deliveryPolicy"
import { recoveryTargets, type correctionInput } from "../application/deliveryRecovery"
import { useOrganization, type Context } from "../context"
import { canSchedule } from "../domain/identity"

export function targetsFor({ draft, account, data }: Context) {
  return canSchedule(account.session) ? recoveryTargets(draft, data.accounts, account.demo) : []
}

export function selectedTarget(state: Context) {
  const { correction, now } = state

  const matches = targetsFor(state).filter(
    ({ channel, job, account }) =>
      (!correction || (correction.channel === channel && correction.attempt === job?.attempt)) &&
      connected(account, now.getTime())
  )

  return matches.length === 1 ? matches[0] : undefined
}

type Command = { retry: { id: string; attempt: string } } | { correction: z.infer<typeof correctionInput> }

export function useRecovery() {
  const { account, draft, flush, reload } = useOrganization()
  const [status, setStatus] = useState<"ready" | "saving" | "saved">("ready")
  const [error, setError] = useState("")

  async function submit(command: Command) {
    if (status !== "ready") {
      return
    }

    setStatus("saving")
    setError("")

    try {
      if (!(await flush())) {
        setStatus("ready")
        setError("Save your other changes first.")

        return
      }

      const root = "/api/organizations/" + encodeURIComponent(account.session?.organizationId ?? "sample")

      const headers = {
        ...organizationHeaders(account),
        "Idempotency-Key": await hash(JSON.stringify([draft.id, command]))
      }

      const response =
        "retry" in command
          ? await fetch(root + "/deliveries/" + encodeURIComponent(command.retry.id) + "/attempts", {
              method: "POST",
              headers: { ...headers, "If-Match": '"' + command.retry.attempt + '"' }
            })
          : await postJson(
              root + "/posts/" + encodeURIComponent(draft.id) + "/corrections",
              command.correction,
              headers
            )

      if (!response.ok) {
        setStatus("ready")
        setError(
          response.status === 409 || response.status === 412
            ? "This delivery changed. Refresh to see the latest result."
            : "Check the account and post, then try again."
        )

        return
      }

      const { id } = z.object({ id: z.string() }).parse(await response.json())
      setStatus("saved")

      if (!(await reload())) {
        setError("Saved. Refresh to see the latest result.")

        return
      }

      return id
    } catch {
      setStatus("ready")
      setError("Couldn’t confirm the result. Check your connection and try again.")
    }
  }

  return { status, error, submit }
}
