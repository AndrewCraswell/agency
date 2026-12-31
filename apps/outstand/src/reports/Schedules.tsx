import { Button } from "@buildkitgg/shadcn/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@buildkitgg/shadcn/dialog"
import { toast } from "@buildkitgg/shadcn/toast"
import { CalendarClock, Pause, Play } from "lucide-react"
import { useState } from "react"
import { nextDelivery, setRecurrence } from "../application/reportRecurrence"
import { useOrganization } from "../context"
import { enabled, reportSetting } from "../domain/reportSettings"

export function Schedules({ draft }: { draft?: string }) {
  const { data, queries, go, change, flush, nameOf, now } = useOrganization()
  const [saving, wait] = useState(false)
  const [error, fail] = useState("")
  const [open, toggle] = useState(false)

  const scheduled = queries.reports.filter((r) =>
    ["on", "paused"].includes(data.preferences[reportSetting(r.id, "repeat")])
  )

  const button = (
    <Button
      variant="outline"
      className="relative pl-8 w-[204px] mt-1 font-semibold"
      onClick={() => {
        if (!scheduled.length && draft) {
          go("09.12", { report: draft })
        }
      }}
    >
      <CalendarClock className="absolute left-3" />
      {scheduled.length ? "Delivery schedules" : "Delivery preferences"}
    </Button>
  )

  if (!scheduled.length) {
    return draft ? button : null
  }

  async function set(id: string, running: boolean) {
    wait(true)
    fail("")

    try {
      const ok = change(
        (w) => setRecurrence(w, id, running),
        running ? "Resumed monthly reports" : "Paused monthly reports"
      )

      if (!ok) {
        fail("Pause the other monthly schedule for this workspace first.")
      } else if (await flush()) {
        toast.add({ title: running ? "Monthly reports resumed" : "Monthly reports paused" })
      } else {
        fail("Couldn’t save the schedule. Try again.")
      }
    } finally {
      wait(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={toggle}>
      <DialogTrigger render={button} />
      <DialogContent className="max-h-[85svh] overflow-auto sm:max-w-xl">
        <DialogTitle>Delivery schedules</DialogTitle>
        <DialogDescription>
          Pausing stops new monthly drafts and automatic delivery of pending monthly reports. Resuming can release a
          pending report.
        </DialogDescription>
        {scheduled.map((r) => {
          const running = data.preferences[reportSetting(r.id, "repeat")] === "on"

          return (
            <section key={r.id} className="border rounded-xl p-4 space-y-2 break-words">
              <h3>
                {nameOf(r.workspaceId)} / {r.title}
              </h3>
              <p>
                {running ? "Active" : "Paused"} / {data.preferences[reportSetting(r.id, "schedule")]}
              </p>
              {running && (
                <small className="block">
                  Next run {nextDelivery(now, data.preferences[reportSetting(r.id, "schedule")], r.period)} at 9 AM
                  Pacific
                </small>
              )}
              <small className="block">
                {enabled(data, r.id, "reviewDelivery") ? "Review before sending" : "Automatic test delivery"}
                {r.recipient && " to " + r.recipient}
              </small>
              <div className="flex gap-2">
                <Button size="sm" disabled={saving} variant="outline" onClick={() => set(r.id, !running)}>
                  {running ? <Pause /> : <Play />}
                  {running ? "Pause" : "Resume"}
                </Button>
                {!r.sentAt && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={saving}
                    onClick={() => {
                      toggle(false)
                      go("09.12", { report: r.id })
                    }}
                  >
                    Edit delivery
                  </Button>
                )}
              </div>
            </section>
          )
        })}
        {draft && !scheduled.some((r) => r.id === draft) && (
          <Button
            variant="outline"
            onClick={() => {
              toggle(false)
              go("09.12", { report: draft })
            }}
          >
            Set up delivery for this draft
          </Button>
        )}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}
