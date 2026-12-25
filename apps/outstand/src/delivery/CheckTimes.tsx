import { Button } from "@buildkitgg/shadcn/button"
import { CalendarClock } from "lucide-react"
import { useState } from "react"
import { reviewHeld } from "../application/postTransitions"
import { useOrganization } from "../context"
import { workspaceZone } from "../domain/clock.ts"
import { localDate, plusDays, validSchedule, reviewError } from "../domain/posts"
import { Artwork } from "../ui/Artwork"
import { When } from "../ui/When"
import { DateTimeFields } from "./DateTimeFields"

export function CheckTimes({ parent }: { parent: string }) {
  const { account, data, posts, workspace, now, change, flush, go } = useOrganization()

  const held = posts.filter(
    (p) =>
      p.workspaceId === workspace.id &&
      p.status === "On hold" &&
      !validSchedule(p.date, now.getTime(), workspaceZone(data.preferences, workspace.id))
  )

  const [times, set] = useState<Record<string, string>>(() =>
    Object.fromEntries(held.map((p, i) => [p.id, localDate(plusDays(now, i + 1)) + "T09:00"]))
  )

  const chosen = held.filter((p) => times[p.id])

  async function submit() {
    const moved = change(
      (w) => reviewHeld(w, workspace.id, chosen, times, new Date(), account.session),
      "Updated missed times for review"
    )

    if (moved && (await flush())) {
      go(parent)
    }
  }

  if (account.session?.access === "Contributor") {
    return null
  }

  return (
    <>
      <p className="text-muted-foreground">{workspace.name}</p>
      <p className="rounded-lg px-4 min-h-[46px] flex gap-3 items-center bg-secondary text-secondary-foreground text-[13px]">
        <CalendarClock size={16} />
        Choose a future time for each post. Selected posts return to internal review.
      </p>
      {held.map((p) => (
        <div key={p.id} className="border rounded-xl p-[18px] space-y-6">
          <div className="flex gap-3 items-center">
            <span className="size-[53px]">
              <Artwork post={p} cover />
            </span>
            <div className="grid gap-1.5">
              <b className="text-[16px]">{p.title}</b>
              <small>
                Missed <When post={p} />
              </small>
            </div>
          </div>
          <div className="grid grid-cols-[1fr_136px] items-end gap-4">
            <DateTimeFields
              label={"New time for " + p.title}
              value={times[p.id]}
              onChange={(v) => set({ ...times, [p.id]: v })}
            />
            <Button variant="link" onClick={() => set({ ...times, [p.id]: "" })}>
              Skip for now
            </Button>
          </div>
          {reviewError(p) && <p>{reviewError(p)}</p>}
        </div>
      ))}
      {!held.length && <p>No missed times.</p>}
      <p className="mt-3 text-muted-foreground">You can leave any of these posts on hold.</p>
      <div className="flex gap-2 justify-between mt-auto pt-5 border-t">
        <Button className="w-[100px] text-[13px]" variant="outline" onClick={() => go(parent)}>
          Cancel
        </Button>
        <Button
          className="w-[215px] text-[13px]"
          disabled={
            !chosen.length ||
            chosen.some(
              (p) =>
                !validSchedule(times[p.id], now.getTime(), workspaceZone(data.preferences, workspace.id)) ||
                !!reviewError(p)
            )
          }
          onClick={submit}
        >
          Send {chosen.length} for review
        </Button>
      </div>
    </>
  )
}
