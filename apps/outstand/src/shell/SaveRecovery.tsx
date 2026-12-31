import { AlertRegion, createAlertManager } from "@buildkitgg/shadcn-alerts-manager"
import { Button } from "@buildkitgg/shadcn/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogTitle } from "@buildkitgg/shadcn/dialog"
import { Download, ExternalLink, RefreshCw } from "lucide-react"
import { useEffect, useState } from "react"
import { useOrganization } from "../context"
import { download } from "../print"

export function SaveRecovery() {
  const { data, status, expired, conflicted, retrySave, reload } = useOrganization()
  const [alerts] = useState(() => createAlertManager())
  const [open, toggle] = useState(expired || conflicted)
  const [busy, wait] = useState(false)
  const [failure, fail] = useState(false)

  useEffect(() => {
    if (open) {
      return
    }

    const handle = alerts.error({
      title: status,
      dismissible: false,
      action: { label: "Review unsaved changes", onClick: () => toggle(true) }
    })

    return () => handle.dismiss()
  }, [open, status, alerts])

  async function recover() {
    wait(true)
    fail(false)

    try {
      if (!(await (conflicted ? reload() : retrySave()))) {
        fail(true)
      }
    } finally {
      wait(false)
    }
  }

  return (
    <>
      <AlertRegion manager={alerts} className="fixed top-3 right-3 max-w-sm z-50" />
      <Dialog open={open} onOpenChange={toggle}>
        <DialogContent>
          <DialogTitle>Changes haven’t synced</DialogTitle>
          <DialogDescription>{status}</DialogDescription>
          {expired && (
            <a className="inline-flex items-center gap-2 underline" target="_blank" rel="noopener" href="/sign-in">
              Open sign-in in a new tab <ExternalLink size={16} />
            </a>
          )}
          {conflicted && <p>Reloading replaces unsaved edits in this tab. Download a copy first to keep them.</p>}
          <Button
            variant="outline"
            className="w-fit"
            onClick={() => download("outstand.json", JSON.stringify(data, null, 2))}
          >
            <Download /> Download organization data
          </Button>
          {failure && <p role="alert">Couldn’t refresh this workspace. Check your connection and access.</p>}
          <DialogFooter>
            <Button variant="ghost" disabled={busy} onClick={() => toggle(false)}>
              Keep editing
            </Button>
            <Button disabled={busy} variant={conflicted ? "destructive" : "default"} onClick={recover}>
              <RefreshCw className={busy ? "motion-safe:animate-spin" : ""} />
              {conflicted ? "Discard edits and reload" : "Retry save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
