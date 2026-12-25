import { Button } from "@buildkitgg/shadcn/button"
import { Label } from "@buildkitgg/shadcn/label"
import { RadioGroup, RadioGroupItem } from "@buildkitgg/shadcn/radio-group"
import { Clock } from "lucide-react"
import { useState } from "react"
import { recoverTime } from "../application/postTransitions"
import { useOrganization } from "../context"
import { workspaceZone } from "../domain/clock.ts"
import { nextSlot } from "../domain/postingTimes"
import { validSchedule } from "../domain/posts"
import { canReschedule, timeIssue } from "../domain/scheduling"
import { Artwork } from "../ui/Artwork"
import { Field } from "../ui/Field"
import { Status } from "../ui/Status"

export function MissedTime({ parent }: { parent: string }) {
  const { draft, data, now, posts, change, flush, account, go } = useOrganization()

  const planned = posts.filter(
    (p) => p.id !== draft.id && p.workspaceId === draft.workspaceId && p.status === "Scheduled"
  )

  const next = nextSlot(data.preferences, now, draft.workspaceId, draft.channels[0] ?? "", planned)
  const [mode, setMode] = useState(next ? "next" : "custom")
  const [custom, setCustom] = useState(draft.date)
  const date = mode === "next" && next ? next : custom

  const editable =
    ["Scheduled", "Approved", "On hold"].includes(draft.status) &&
    canReschedule(draft, account.session) &&
    !draft.clientReview?.length

  const issue = timeIssue(draft, date, data.posts, data.accounts, now, data.preferences)
  const pending = draft.status === "On hold"

  const notice = validSchedule(draft.date, now.getTime(), workspaceZone(data.preferences, draft.workspaceId))
    ? "Choose when this post should go out."
    : "The planned time has passed. Choose a new time."

  return (
    <>
      <p className="bg-amber-100/70 dark:bg-amber-950 text-amber-900 dark:text-amber-100 flex items-center gap-3 rounded-lg px-3.5 py-3.5 text-[13px]">
        <Clock className="size-4" />
        {editable ? notice : "You can change the time once the post is approved."}
      </p>
      <div className="flex items-center gap-3 mt-5">
        <span className="size-12 shrink-0">
          <Artwork post={draft} cover />
        </span>
        <div className="grow min-w-0 grid gap-1.5">
          <h3 className="truncate text-[15px]">{draft.title}</h3>
          <small className="truncate">{draft.channels.join(", ")}</small>
        </div>
        <Status post={draft} />
      </div>
      <RadioGroup className="mt-8 gap-[46px]" aria-label="Publishing time" value={mode} onValueChange={setMode}>
        <Label className="items-start gap-3">
          <RadioGroupItem className="size-[18px] mt-0.5" disabled={!next} value="next" />
          <span className="grid gap-2 text-[15px]">
            Next available time
            <small className="font-normal text-[13px]">
              {next
                ? new Date(next).toLocaleString("en-US", {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                    hour: "numeric",
                    minute: "2-digit"
                  })
                : "No openings in the saved schedule."}
            </small>
          </span>
        </Label>
        <Label className="items-start gap-3">
          <RadioGroupItem className="size-[18px] mt-0.5" value="custom" />
          <span className="grid gap-2 text-[15px]">
            Choose a different time
            <small className="font-normal text-[13px]">
              {pending ? "The post stays on hold until you resume publishing." : "Choose a future date and time."}
            </small>
          </span>
        </Label>
      </RadioGroup>
      {mode === "custom" && <Field type="datetime-local" label="Publish time" value={custom} onChange={setCustom} />}
      {date && issue && <output>{issue}</output>}
      <div className="mt-auto border-t pt-5 flex gap-3 justify-end [&_button]:text-[13px]">
        <Button className="w-[86px]" variant="outline" onClick={() => go(parent)}>
          Cancel
        </Button>
        <Button
          className="w-40"
          disabled={!editable || !!issue}
          onClick={async () => {
            const updated = change((w) => recoverTime(w, draft, date, new Date(), account.session))

            if (updated && (await flush())) {
              go("02.01")
            }
          }}
        >
          {pending ? "Save time" : "Schedule post"}
        </Button>
      </div>
    </>
  )
}
