import { useState } from "react"
import { saveConnectionDraft } from "../application/workspaces"
import { useOrganization } from "../context"

export function useRequestDraft() {
  const { account, workspace, data, change, flush, go } = useOrganization()
  const contact = "connectEmail-" + workspace?.id
  const key = "message-" + workspace?.id
  const [email, setEmail] = useState(data.preferences[contact] ?? data.preferences["contact-" + workspace?.id] ?? "")
  const [message, setMessage] = useState(account.demo ? (data.preferences[key] ?? "") : "")

  async function preview(platforms: string[], target: "11.07" | "11.08" = "11.07") {
    change((w) => saveConnectionDraft(w, workspace.id, platforms, email, message))

    if (await flush()) {
      go(target)
    }
  }

  return { email, setEmail, message, setMessage, preview }
}
