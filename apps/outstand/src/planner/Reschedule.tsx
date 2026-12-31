import { Button } from "@buildkitgg/shadcn/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@buildkitgg/shadcn/dialog"
import { toast } from "@buildkitgg/shadcn/toast"
import { useState } from "react"
import { useOrganization } from "../context"
import { DateTimeFields } from "../delivery/DateTimeFields"
import { workspaceZone } from "../domain/clock.ts"
import { zoneName } from "../domain/dates"
import type { Post } from "../domain/model"
import { defaultTime, reschedule, timeIssue } from "../domain/scheduling"
import { Artwork } from "../ui/Artwork"
import type { SurfaceVisibility } from "../ui/useSurface"
import { When } from "../ui/When"

type RescheduleProps = ({ inline: true; visibility?: never } | { inline?: false; visibility: SurfaceVisibility }) & {
  posts: Post[]
  initial?: string
  onClose: () => void
  onSaved?: () => void
}

export function Reschedule({ visibility, posts, initial, onClose, onSaved, inline = false }: RescheduleProps) {
  const { change, flush, account, data, now, nameOf } = useOrganization()
  const [times, setTimes] = useState(() => posts.map((p, i) => initial ?? defaultTime(p, now, i)))
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const changes = new Map(posts.map((p, i) => [p.id, times[i]]))
  const plan = data.posts.map((p) => ({ ...p, date: changes.get(p.id) ?? p.date }))
  const issues = posts.map((p, i) => timeIssue(p, times[i], plan, data.accounts, now, data.preferences))
  const single = posts.length === 1
  const changed = posts.some((p, i) => times[i] !== p.date)
  const message = single ? "Moved " + posts[0].title : "Updated times for " + posts.length + " posts"

  async function handleSave() {
    setPending(true)

    if (!(await flush())) {
      setError("Save the workspace before changing times.")
      setPending(false)

      return
    }

    if (!change((w) => reschedule(w, changes, new Date(), account.session), message)) {
      setError("Check the times and try again. A post or its availability has changed.")
    } else if (await flush()) {
      toast.add({ title: message })
      onSaved?.()
      onClose()

      return
    } else {
      setError("The new times didn’t save. Reload the workspace to try again.")
    }

    setPending(false)
  }

  const fields = (
    <>
      <div className="max-h-[55svh] overflow-y-auto divide-y -mx-1 px-1">
        {posts.map((p, i) => (
          <section key={p.id} className="grid gap-3 py-4 first:pt-0 last:pb-1">
            {!inline && (
              <div className="flex items-center gap-3">
                <Artwork post={p} />
                <div className="min-w-0">
                  <b className="block truncate">{p.title}</b>
                  <small className="flex items-center gap-3">
                    <span className="truncate">{nameOf(p.workspaceId)}</span>
                    <When post={p} />
                  </small>
                </div>
              </div>
            )}
            <DateTimeFields
              label={single ? p.title : i + 1 + " / " + p.title}
              value={times[i]}
              onChange={(time) => {
                setError("")
                setTimes(times.with(i, time))
              }}
            />
            {issues[i] && (
              <p role="alert" className="text-destructive text-sm">
                {issues[i]}
              </p>
            )}
          </section>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={pending}>
          Cancel
        </Button>
        <Button disabled={pending || !changed || issues.some(Boolean)} onClick={handleSave}>
          {single ? "Save time" : "Save times"}
        </Button>
      </DialogFooter>
    </>
  )

  if (inline) {
    return <div className="grid gap-3">{fields}</div>
  }

  return (
    <Dialog
      {...visibility}
      onOpenChange={(open) => {
        if (!open && !pending) {
          onClose()
        }
      }}
    >
      <DialogContent className="sm:max-w-lg gap-5">
        <DialogHeader>
          <DialogTitle>{single ? "Reschedule post" : "Reschedule " + posts.length + " posts"}</DialogTitle>
          <DialogDescription>
            Times are in {zoneName(now, workspaceZone(data.preferences, posts[0]?.workspaceId ?? data.selected))}.{" "}
            {single ? "The post keeps its current status." : "Post statuses won’t change."}
          </DialogDescription>
        </DialogHeader>
        {fields}
      </DialogContent>
    </Dialog>
  )
}
