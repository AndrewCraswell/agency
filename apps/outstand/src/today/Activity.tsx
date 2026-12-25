import { Button } from "@buildkitgg/shadcn/button"
import { ChevronRight } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { localDate, plusDays } from "../domain/posts"
import { Choice } from "../ui/Choice"
import { Face } from "../ui/Face"
import { WorkspacePicker } from "../ui/WorkspacePicker"
import { useActivity } from "./useActivity"

export function Activity() {
  const { data, now, nameOf, account } = useOrganization()
  const [filter, setFilter] = useState("All activity")

  const activity = useActivity()
  const events = activity.filter((event) => filter === "All activity" || filter === event.type)

  const dates = new Map([
    [localDate(now), "Today"],
    [localDate(plusDays(now, -1)), "Yesterday"]
  ])

  return (
    <>
      <div className="grid grid-cols-2 gap-4 [&>div]:w-full [&>div]:max-w-none [&_select]:w-full [&_select]:h-10">
        {account.session?.role !== "Member" && <WorkspacePicker all />}
        <Choice
          label="Activity"
          value={filter}
          options={["All activity", ...new Set(activity.map((event) => event.type))]}
          onChange={setFilter}
        />
      </div>
      {[...new Set(events.map((e) => localDate(e.time)))].map((date) => (
        <section key={date} className="grid pt-4 grid-cols-[minmax(0,1fr)]">
          <small className="mb-1 uppercase font-semibold text-[11px] tracking-wider">{dates.get(date) ?? date}</small>
          {events
            .filter((e) => localDate(e.time) === date)
            .map((e) => (
              <Button
                key={e.id}
                className="grid grid-cols-[34px_1fr_20px] w-full max-w-full min-w-0 gap-4 text-left px-0 py-0 h-auto"
                variant="ghost"
                onClick={e.visit}
              >
                <span className="mt-4 self-start [&>span]:size-[34px] [&_svg]:size-[17px]">
                  <Face name={nameOf(e.workspaceId) || data.name} large />
                </span>
                <span className="min-w-0 grid content-start gap-1 border-b py-4">
                  <span className="truncate font-semibold" title={e.title}>
                    {e.title}
                  </span>
                  <small className="font-normal">
                    {nameOf(e.workspaceId) || data.name} at{" "}
                    {e.time.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                  </small>
                  <span className="mt-2 text-primary text-[13px]">{e.action}</span>
                </span>
                <ChevronRight className="text-muted-foreground" />
              </Button>
            ))}
        </section>
      ))}
      {!events.length && <p>No activity for this filter.</p>}
    </>
  )
}
