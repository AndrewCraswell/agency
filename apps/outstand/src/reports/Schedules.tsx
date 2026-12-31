import { Button } from "@buildkitgg/shadcn/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@buildkitgg/shadcn/dialog"
import { Label } from "@buildkitgg/shadcn/label"
import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { toast } from "@buildkitgg/shadcn/toast"
import { CalendarClock, Pause, Play } from "lucide-react"
import { useState } from "react"
import { nextDelivery, setRecurrence } from "../application/reportRecurrence"
import { useOrganization } from "../context"
import { enabled, reportSetting } from "../domain/reportSettings"

export function Schedules() {
  const { data, queries, go, change, flush, nameOf, now } = useOrganization()
  const [saving, wait] = useState(false)
  const [error, fail] = useState("")
  const [open, toggle] = useState(false)

  const [chosen, select] = useState("")

  const scheduled = queries.reports.filter((r) =>
    ["on", "paused"].includes(data.preferences[reportSetting(r.id, "repeat")])
  )

  const active = new Set(scheduled.map((r) => r.id))
  const drafts = queries.reports.filter((r) => !r.sentAt && !active.has(r.id))
  const draft = drafts.find((r) => r.id === chosen) ?? drafts.find((r) => r.id === queries.report?.id) ?? drafts[0]

  const setup = draft ? "Choose a draft to set up a recurring report." : "Create a draft to set up a recurring report."

  function close(opened: boolean) {
    toggle(opened)
    fail("")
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
    } catch {
      fail("Couldn’t save the schedule. Try again.")
    } finally {
      wait(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogTrigger
        render={<Button variant="outline" className="relative pl-8 sm:w-[204px] mt-1 font-medium shadow-none" />}
      >
        <CalendarClock className="absolute left-3" />
        Delivery schedules
      </DialogTrigger>
      <DialogContent className="max-h-[85svh] overflow-auto sm:max-w-xl">
        <DialogTitle>Delivery schedules</DialogTitle>
        <DialogDescription>
          {scheduled.length
            ? "Pausing stops new monthly drafts and holds pending deliveries. Resuming can release pending reports."
            : setup}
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
        {draft ? (
          <div className="grid gap-4">
            <Label className="grid gap-2 min-w-0 [&_[data-slot=native-select-wrapper]]:w-full [&_select]:w-full">
              Report draft
              <NativeSelect aria-label="Report draft" value={draft.id} onChange={(event) => select(event.target.value)}>
                {drafts.map((r) => (
                  <NativeSelectOption key={r.id} value={r.id}>
                    {nameOf(r.workspaceId)} / {r.period} / {r.title}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Label>
            <Button
              variant="outline"
              onClick={() => {
                toggle(false)
                go("09.12", { report: draft.id })
              }}
            >
              Set up delivery for this draft
            </Button>
          </div>
        ) : (
          <Button
            variant="outline"
            onClick={() => {
              toggle(false)
              go("09.08")
            }}
          >
            Create a new draft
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
