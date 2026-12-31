import { Button } from "@buildkitgg/shadcn/button"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight } from "lucide-react"
import { useState } from "react"
import { workspaceQueue } from "../application/reviewQueue"
import { useOrganization } from "../context"
import { weekday } from "../domain/dates"
import { groupPosts, localDate, monday, plusDays } from "../domain/posts"
import { Artwork } from "../ui/Artwork"
import { Choice } from "../ui/Choice"
import { Status } from "../ui/Status"

export function ClientCalendar() {
  const { draft, queries, edit, now } = useOrganization()
  const [mode, setMode] = useState("Week")
  const [channel, choose] = useState("All channels")
  const [offset, change] = useState(0)
  const month = mode === "Month"
  const start = month ? new Date(now.getFullYear(), now.getMonth() + offset, 1) : monday(plusDays(now, 7 * offset))

  const days = Array.from(
    { length: month ? new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate() : 7 },
    (_, i) => plusDays(start, i)
  )

  const notes = queries.workspaces.find((c) => c.id === draft.workspaceId)?.calendarNotes?.filter((n) => n.shared) ?? []
  const posts = queries.posts.filter((p) => p.workspaceId === draft.workspaceId && p.status !== "Draft" && !!p.date)

  const from = localDate(start)
  const last = days[days.length - 1]
  const until = localDate(plusDays(last, 1))

  const visible = posts
    .filter((p) => (channel === "All channels" || p.channels.includes(channel)) && p.date >= from && p.date < until)
    .sort((a, b) => a.date.localeCompare(b.date))

  const byDay = groupPosts(visible, (p) => p.date.slice(0, 10))

  const queue = workspaceQueue(visible, draft.workspaceId)
  const pending = new Set(queue)
  const period = month ? "month" : "week"

  const next = workspaceQueue(posts, draft.workspaceId)
    .filter(
      (p) => (channel === "All channels" || p.channels.includes(channel)) && p.date.slice(0, 10) > localDate(last)
    )
    .sort((a, b) => a.date.localeCompare(b.date))[0]

  const title = new Intl.DateTimeFormat(
    "en-US",
    month ? { month: "long", year: "numeric" } : { month: "long", day: "numeric" }
  ).formatRange(start, last)

  return (
    <div className="px-[4.15%] pt-[47px] pb-6 max-[1150px]:px-5 max-[1150px]:pt-7">
      <div className="flex flex-wrap items-center gap-3 [&_select]:w-[180px]">
        <h1 className="min-w-[212px] max-[1150px]:min-w-0 max-[1150px]:text-2xl" aria-live="polite">
          {title}
        </h1>
        <Button variant="outline" size="icon-sm" aria-label="Previous period" onClick={() => change(offset - 1)}>
          <ChevronLeft />
        </Button>
        <Button variant="outline" size="icon-sm" aria-label="Next period" onClick={() => change(offset + 1)}>
          <ChevronRight />
        </Button>
        <Button variant="outline" className="w-[76px]" onClick={() => change(0)}>
          Today
        </Button>
        <div className="grow" />
        <Tabs
          value={mode}
          onValueChange={(m) => {
            change(0)
            setMode(m)
          }}
        >
          <TabsList aria-label="Calendar period" className="w-[175px]">
            <TabsTrigger value="Week">Week</TabsTrigger>
            <TabsTrigger value="Month">Month</TabsTrigger>
          </TabsList>
        </Tabs>
        <Choice
          label="Calendar channel"
          options={["All channels", ...new Set(posts.flatMap((p) => p.channels))]}
          value={channel}
          onChange={choose}
        />
        <Button
          className="min-[1281px]:ml-16 min-[1281px]:mr-3 w-[230px] text-[13px]"
          disabled={!queue.length}
          onClick={() => edit(queue[0], "07.08")}
        >
          <ArrowRight />
          <span className="grow">
            Review {queue.length} this {period}
          </span>
        </Button>
      </div>
      <div className="grid grid-cols-7 border mt-[57px] max-[1150px]:mt-7 overflow-hidden">
        {days.map((day) => (
          <section
            key={localDate(day)}
            style={{ gridColumnStart: ((day.getDay() + 6) % 7) + 1 }}
            className={
              month
                ? "border p-2 space-y-2 min-h-28"
                : "border-r last:border-0 pt-5 px-[11px] max-[1150px]:px-2 pb-6 space-y-5 min-h-[66.25svh]"
            }
          >
            <h3 className={month ? undefined : "text-center mb-10"}>{weekday(day)}</h3>
            {notes
              .filter((n) => n.date === localDate(day))
              .map((n) => (
                <section key={n.id} className="p-3 rounded-lg bg-secondary break-words">
                  <b>{n.title}</b>
                  <p>{n.body}</p>
                </section>
              ))}
            {byDay.get(localDate(day))?.map((p) => (
              <div
                className={
                  month
                    ? "grid min-w-0 gap-2 border rounded-lg p-2"
                    : "grid min-w-0 gap-2 [&_[data-slot=badge]]:mt-5 [&_[data-slot=badge]]:rounded-md [&_[data-slot=badge]]:h-6"
                }
                key={p.id}
              >
                {!month && p.asset && (
                  <div className="aspect-[165/196] grid place-items-center bg-muted rounded-lg mb-3">
                    <Artwork post={p} cover />
                  </div>
                )}
                {!month && !p.asset && (
                  <div className="grid place-items-start rounded-lg p-3 bg-muted text-primary">
                    <Artwork post={p} cover />
                  </div>
                )}
                <b className="line-clamp-2 wrap-anywhere text-[15px]">{p.title}</b>
                <small>
                  {p.format === "Article"
                    ? "Blog article"
                    : new Date(p.date).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                </small>
                <Status post={p} />
                {pending.has(p) && (
                  <Button
                    variant="secondary"
                    aria-label={"Review " + p.title}
                    className={month ? "w-full px-1" : "mt-6 text-[13px] mx-1"}
                    onClick={() => edit(p, "07.08")}
                  >
                    <ArrowRight />
                    <span className="grow">Review</span>
                  </Button>
                )}
              </div>
            ))}
          </section>
        ))}
      </div>
      {next && (
        <aside className="mt-[22px] flex items-center gap-3 bg-secondary rounded-lg px-4 py-1.5">
          <CalendarDays className="text-primary" size={16} />
          <b className="mr-5 text-primary">
            {!month && next.date < localDate(plusDays(last, 8)) ? "Next week" : "Up next"}
          </b>
          <p className="grow">
            {next.title} needs your approval for{" "}
            {new Date(next.date).toLocaleDateString("en-US", { month: "long", day: "numeric" })}.
          </p>
          <Button variant="outline" className="w-[155px] text-[13px]" onClick={() => edit(next, "07.08")}>
            <ArrowRight />
            <span className="grow">Review post</span>
          </Button>
        </aside>
      )}
    </div>
  )
}
