import { Button } from "@buildkitgg/shadcn/button"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { ArrowRight, CalendarDays, ChevronLeft, ChevronRight } from "lucide-react"
import { workspaceQueue } from "../application/reviewQueue"
import { useOrganization } from "../context"
import { scheduleInstant, workspaceZone } from "../domain/clock"
import { weekday } from "../domain/dates"
import type { Post } from "../domain/model"
import { localDate, monday, plusDays } from "../domain/posts"
import { Choice } from "../ui/Choice"
import { ClientCalendarPost } from "./ClientCalendarPost"

export type CalendarView = { period: string; channel: string; anchor?: Date }

type CalendarProps = {
  workspaceId: string
  view: CalendarView
  onChange: (view: CalendarView) => void
  onReview: (post: Post, channel: string) => void
}

const firstColumn = [
  "lg:col-start-7",
  "lg:col-start-1",
  "lg:col-start-2",
  "lg:col-start-3",
  "lg:col-start-4",
  "lg:col-start-5",
  "lg:col-start-6"
]

export function ClientCalendar({ workspaceId, view, onChange, onReview }: CalendarProps) {
  const { data, queries, now } = useOrganization()
  const timeZone = workspaceZone(data.preferences, workspaceId)
  const date = new Intl.DateTimeFormat("sv-SE", { timeZone })
  const time = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" })
  const today = date.format(now)
  const anchor = view.anchor ?? new Date(today + "T12:00")
  const month = view.period === "Month"
  const start = month ? new Date(anchor.getFullYear(), anchor.getMonth(), 1) : monday(anchor)

  const days = Array.from(
    { length: month ? new Date(start.getFullYear(), start.getMonth() + 1, 0).getDate() : 7 },
    (_, i) => plusDays(start, i)
  )

  const notes = queries.workspaces.find((c) => c.id === workspaceId)?.calendarNotes?.filter((n) => n.shared) ?? []
  const posts = queries.posts.filter((p) => p.workspaceId === workspaceId && p.status !== "Draft" && !!p.date)
  const channels = ["All channels", ...new Set(posts.flatMap((p) => p.channels))]
  const channel = channels.includes(view.channel) && view.channel !== "All channels" ? view.channel : ""
  const from = localDate(start)
  const last = days[days.length - 1]
  const until = localDate(plusDays(last, 1))

  const dated = posts
    .flatMap((post) => {
      if (channel && !post.channels.includes(channel)) {
        return []
      }

      const instant = scheduleInstant(post.date, timeZone)

      return instant !== undefined && Number.isFinite(instant) ? [{ post, instant, day: date.format(instant) }] : []
    })
    .sort((a, b) => a.instant - b.instant)

  const visible = dated.filter((entry) => entry.day >= from && entry.day < until)

  const pending = new Set(
    workspaceQueue(posts, workspaceId).filter((post) => !channel || post.clientReview?.includes(channel))
  )

  const queue = visible.filter((entry) => pending.has(entry.post))
  const period = month ? "month" : "week"
  const upcoming = dated.find((entry) => entry.day >= until && pending.has(entry.post))
  const next = upcoming ?? queue[0]

  const title = new Intl.DateTimeFormat(
    "en-US",
    month ? { month: "long", year: "numeric" } : { month: "long", day: "numeric" }
  ).formatRange(start, last)

  function move(by: number) {
    const target = month ? new Date(start.getFullYear(), start.getMonth() + by, 1) : plusDays(anchor, 7 * by)
    onChange({ ...view, anchor: target })
  }

  return (
    <div className="px-[4.15%] pt-[47px] pb-6 max-[1150px]:px-5 max-[1150px]:pt-7">
      <div className="flex flex-wrap items-center gap-3 [&_select]:w-[180px] max-sm:[&_select]:w-full max-sm:[&_[data-slot=native-select-wrapper]]:flex-1">
        <h1
          className="min-w-[212px] font-bold text-[30px] max-[1150px]:min-w-0 max-[1150px]:text-2xl max-sm:w-full"
          aria-live="polite"
        >
          {title}
        </h1>
        <Button variant="outline" size="icon-sm" aria-label="Previous period" onClick={() => move(-1)}>
          <ChevronLeft />
        </Button>
        <Button variant="outline" size="icon-sm" aria-label="Next period" onClick={() => move(1)}>
          <ChevronRight />
        </Button>
        <Button variant="outline" className="w-[76px]" onClick={() => onChange({ ...view, anchor: undefined })}>
          Today
        </Button>
        <div className="grow max-sm:hidden" />
        <Tabs value={view.period} onValueChange={(value) => onChange({ ...view, period: value })}>
          <TabsList aria-label="Calendar period" className="w-[175px] max-sm:w-[150px]">
            <TabsTrigger value="Week">Week</TabsTrigger>
            <TabsTrigger value="Month">Month</TabsTrigger>
          </TabsList>
        </Tabs>
        <Choice
          label="Calendar channel"
          options={channels}
          value={channel || "All channels"}
          onChange={(value) => onChange({ ...view, channel: value })}
        />
        <Button
          className="min-[1281px]:ml-16 min-[1281px]:mr-3 w-[230px] max-xl:w-auto max-sm:flex-1 text-[13px]"
          disabled={!queue.length}
          onClick={() => onReview(queue[0].post, channel)}
        >
          <ArrowRight />
          <span className="grow">
            {queue.length ? "Review " + queue.length + " this " + period : "No reviews this " + period}
          </span>
        </Button>
      </div>
      <div
        key={from + period + channel}
        className="grid grid-cols-1 lg:grid-cols-7 border mt-[57px] max-[1150px]:mt-7 motion-safe:animate-reveal"
      >
        {days.map((day, index) => {
          const key = localDate(day)
          const entries = visible.filter((entry) => entry.day === key)
          const shared = notes.filter((n) => n.date === key)
          const empty = !entries.length && !shared.length

          return (
            <section
              key={key}
              className={
                "min-w-0 max-lg:p-3 max-lg:border-b max-lg:last:border-b-0 max-lg:space-y-2 " +
                (month
                  ? "lg:border lg:p-2 lg:space-y-2 lg:min-h-28 "
                  : "lg:border-r last:border-r-0 lg:pt-5 lg:px-[11px] lg:max-[1150px]:px-2 lg:pb-6 lg:space-y-5 lg:min-h-[66.25svh] ") +
                (index === 0 ? firstColumn[day.getDay()] : "") +
                (month && empty ? " max-lg:hidden" : "")
              }
            >
              <h3
                aria-current={key === today ? "date" : undefined}
                className={month ? undefined : "lg:text-center lg:mb-10"}
              >
                {weekday(day)}
              </h3>
              {empty && <small className="lg:hidden">No posts</small>}
              {shared.map((n) => (
                <section key={n.id} className="p-3 rounded-lg bg-secondary wrap-anywhere">
                  <b>{n.title}</b>
                  <p>{n.body}</p>
                </section>
              ))}
              {entries.map(({ post, instant }) => (
                <ClientCalendarPost
                  key={post.id}
                  post={post}
                  time={time.format(instant)}
                  month={month}
                  channel={channel}
                  onReview={pending.has(post) ? () => onReview(post, channel) : undefined}
                />
              ))}
            </section>
          )
        })}
      </div>
      {!visible.length && (
        <div className="flex items-center gap-3 mt-4">
          <output>
            No {channel && channel + " "}posts this {period}.
          </output>
          {channel && (
            <Button variant="outline" onClick={() => onChange({ ...view, channel: "All channels" })}>
              Show all channels
            </Button>
          )}
        </div>
      )}
      {next && (
        <aside className="mt-[22px] flex flex-wrap items-center gap-3 bg-secondary rounded-lg px-4 py-1.5">
          <CalendarDays className="text-primary" size={16} />
          <b className="mr-5 text-primary">
            {!month && next.day >= until && next.day < localDate(plusDays(last, 8)) ? "Next week" : "Up next"}
          </b>
          <p className="grow wrap-anywhere">
            {next.post.title} needs your approval for{" "}
            {new Date(next.day + "T12:00").toLocaleDateString("en-US", { month: "long", day: "numeric" })}.
          </p>
          <Button variant="outline" className="w-[155px] text-[13px]" onClick={() => onReview(next.post, channel)}>
            <ArrowRight />
            <span className="grow">Review post</span>
          </Button>
        </aside>
      )}
    </div>
  )
}
