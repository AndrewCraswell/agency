import { Button } from "@buildkitgg/shadcn/button"
import { CloudOff, Copy, History, RefreshCw, TriangleAlert } from "lucide-react"
import { useOrganization } from "../context"

export function DraftNotice() {
  const { recovery } = useOrganization()

  if (!recovery) {
    return null
  }

  const { offline, conflict, unsafe, failed, busy, restored, automatic, recover } = recovery

  if (!unsafe && !offline && !conflict && !failed && !restored) {
    return null
  }

  const urgent = unsafe || conflict || failed
  const statusIcon = urgent ? TriangleAlert : History
  const Icon = offline ? CloudOff : statusIcon

  function message() {
    if (unsafe) {
      return "Your browser couldn’t back up these edits. Keep this tab open until you save."
    }

    if (offline) {
      return automatic
        ? "Offline. Your draft will sync when you reconnect."
        : "Offline. Your edits are saved on this device. Reconnect to sync."
    }

    if (conflict) {
      return "The workspace changed. Save your edits as a separate draft or use the latest version."
    }

    if (failed) {
      return "Couldn’t sync. Your edits are saved on this device."
    }

    return automatic
      ? "Recovered your edits. Saving your draft…"
      : "Recovered your edits from this device. Save when you’re ready."
  }

  return (
    <div
      role={urgent ? "alert" : "status"}
      className="flex flex-wrap gap-3 items-center bg-muted px-6 py-2 border-b text-sm motion-safe:animate-reveal"
    >
      <Icon className="size-4" />
      <span className="grow">{message()}</span>
      {conflict && (
        <>
          <Button size="sm" variant="outline" disabled={offline || busy} onClick={() => recover("latest")}>
            Use latest version
          </Button>
          <Button size="sm" disabled={offline || busy} onClick={() => recover("copy")}>
            <Copy />
            Save as new draft
          </Button>
        </>
      )}
      {!conflict && failed && automatic && (
        <Button size="sm" variant="outline" disabled={busy || offline} onClick={() => recover("retry")}>
          <RefreshCw />
          Retry save
        </Button>
      )}
    </div>
  )
}
