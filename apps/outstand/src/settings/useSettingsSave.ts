import { toast } from "@buildkitgg/shadcn/toast"
import { useState } from "react"
import { useOrganization } from "../context"

export function useSettingsSave() {
  const { flush, snapshot, go } = useOrganization()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  async function submit(write: () => void | Promise<void>, message: string, destination?: string) {
    if (saving) {
      return false
    }

    const start = location.href
    setSaving(true)
    setError("")

    try {
      await write()

      if (!(await flush())) {
        setError(
          snapshot().conflicted
            ? "Someone else saved changes. Reload before editing again."
            : "Couldn’t confirm the save. Check your connection and try again."
        )

        return false
      }

      toast.add({ title: message })

      if (destination && location.href === start) {
        go(destination)
      }

      return true
    } catch {
      setError("Couldn’t save your changes. Check the details and try again.")

      return false
    } finally {
      setSaving(false)
    }
  }

  return { saving, error, submit }
}
