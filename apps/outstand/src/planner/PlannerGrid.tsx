import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Progress } from "@buildkitgg/shadcn/progress"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Plus,
  Image,
  Newspaper,
  Type,
  NotebookPen,
  GripVertical
} from "lucide-react"
import { useState, type KeyboardEvent } from "react"
import { canEditPost } from "../compose/usePostAccess"
import { useOrganization } from "../context"
import { workspaceZone } from "../domain/clock.ts"
import { weekday, slotKey, zoneName } from "../domain/dates"
import { weeklyProgress, shortfalls } from "../domain/goals"
import { canManage } from "../domain/identity"
import { type Post } from "../domain/model"
import { groupPosts, monday, localDate } from "../domain/posts"
import { PostMarker } from "../today/PostMarker"
import { Artwork } from "../ui/Artwork"
import { Face } from "../ui/Face"
import { PostPopover } from "../ui/PostPopover"
import { PostRow } from "../ui/PostRow"
import { ResultPages } from "../ui/ResultPages"
import { Status, statusColor } from "../ui/Status"
import { useSurface } from "../ui/useSurface"
import { hourlyPlacement, hourPosition } from "./calendar"
import { Channels } from "./Channels"
import { Reschedule } from "./Reschedule"
import { useCalendarMove } from "./useCalendarMove"

export function PlannerGrid({
  days,
  offset,
  setOffset,
  posts,
  month,
  dense,
  focused,
  content,
  setContent
}: {
  offset: number
  setOffset: (value: number) => void
  days: Date[]
  posts: Post[]
  month: boolean
  dense: boolean
  content: string
  setContent: (value: string) => void
  focused: boolean
}) {
  const { go, now, id, edit, nameOf, settings, workspaces, account, select, data } = useOrganization()

  const notes = workspaces.flatMap((c) => c.calendarNotes ?? [])

  const colors = {
    Teal: "bg-teal-100 text-teal-950",
    Rose: "bg-rose-100 text-rose-950",
    Amber: "bg-amber-100 text-amber-950",
    Green: "bg-secondary text-secondary-foreground",
    Blue: "bg-blue-100 text-blue-950"
  }

  const compact = focused || id === "02.13",
    hourly = id === "02.05"

  const { total: goal, planned, goals } = weeklyProgress(workspaces, data.posts, month ? monday(now) : days[0])

  const gaps = shortfalls(goals).map((row) => row.workspace)

  const short = !month && !compact && !hourly
  let columns = "grid-cols-7"

  let dayStyle =
    "px-[5px] space-y-2 min-[1281px]:mt-px min-h-[calc(100vh-290px)] max-[1281px]:h-[calc(100svh-272px)] max-[1281px]:min-h-96 max-[1281px]:overflow-y-auto"

  let cardStyle =
    "h-[66px] gap-0.5 px-1.5 py-1 max-[1281px]:h-[60px] min-[1152px]:max-[1281px]:h-[63px] min-[1152px]:max-[1281px]:gap-0.5 max-[1281px]:gap-0"

  let slotsStyle = "grid gap-1.5 max-[1281px]:gap-[3px] min-[1152px]:max-[1281px]:gap-[5px]"

  if (month) {
    dayStyle = dense ? "h-[132px] px-1.5 pt-1 overflow-y-auto" : "h-48 px-1.5 pt-1 overflow-y-auto"
    slotsStyle = "grid gap-1"
    cardStyle = dense
      ? "px-1.5 py-1 h-[25px] border-0 shadow-none rounded [&>span]:text-xs [&_svg]:size-[13px] "
      : "px-2 py-2 h-10 border-0 shadow-none "
  } else if (hourly) {
    columns = "grid-cols-[82px_repeat(7,minmax(0,1fr))] min-[1350px]:mr-[5px]"
    dayStyle = "relative"
    cardStyle = "px-2 gap-0 justify-center border-0 shadow-none "
    slotsStyle = "grid grid-rows-none auto-rows-[66px] relative pb-[110px]"
  } else if (short) {
    columns = "grid-cols-5"
    dayStyle = "px-[11px] flex flex-col gap-[19px] min-h-[640px]"
    cardStyle = "h-[216px] p-[11px] gap-2 rounded-[11px] bg-card "
    slotsStyle = "grid gap-[9px]"
  }

  const visible = short ? days.slice(offset, offset + 5) : days
  const byDay = groupPosts(posts, (p) => p.date.slice(0, 10))
  const dates = new Set(days.map(localDate))
  const week = days.flatMap((d) => byDay.get(localDate(d)) ?? [])
  const drafts = byDay.get("") ?? []

  const calendar = visible.map((day) => {
    const date = localDate(day)
    const list = (byDay.get(date) ?? []).toSorted((a, b) => a.date.localeCompare(b.date))

    const groups = compact || hourly ? groupSlots(list, hourly) : list.map((p) => [p])

    return { day, date, list, groups }
  })

  const cards = calendar.flatMap(({ groups }) => groups.filter((group) => group.length === 1).flat())
  const [preview, setPreview] = useState<string | null>()

  const featured = focused
    ? (cards.find((post) => post.format === "Text" && post.date.startsWith(localDate(days[2]))) ?? cards[0])
    : undefined

  const active = preview === undefined ? featured?.id : preview

  function togglePreview(id: string, open: boolean) {
    if (open) {
      setPreview(id)
    } else {
      setPreview((current) => (current === undefined || current === id ? null : current))
    }
  }

  function browse(direction: -1 | 1) {
    const index = cards.findIndex((post) => post.id === active)
    setPreview(cards[(index + direction + cards.length) % cards.length].id)
  }

  const hours = week.map((p) => Number(p.date.slice(11, 13)))
  const first = Math.min(8, ...hours)
  const last = Math.max(17, ...hours)
  const { dragProps, dropProps, moving: pendingMove, close, target } = useCalendarMove(hourly, first, last)
  const { item: moving, visibility } = useSurface(pendingMove)
  const current = localDate(now)
  const withNotes = hourly && notes.some((n) => days.some((day) => localDate(day) === n.date))

  let containerStyle = ""

  if (month) {
    containerStyle =
      "grid grid-cols-[minmax(0,1fr)_16rem] gap-5 border-t mt-7 min-[1281px]:-mx-9 min-[1281px]:pl-[22px] min-[1281px]:pr-[23px]"
  } else if (short) {
    containerStyle = "bg-muted -mx-3 px-3 min-[1281px]:-mx-9 min-[1281px]:px-9 min-[1281px]:-mt-3 min-[1281px]:pt-3"
  }

  function navigateCard(event: KeyboardEvent<HTMLButtonElement>) {
    const target = event.currentTarget

    if (event.metaKey || event.altKey || event.ctrlKey) {
      return
    }

    const buttons = (column: Element) => Array.from(column.querySelectorAll<HTMLButtonElement>("[data-slot-card]"))

    const column = target.closest("[data-planner-day]")

    if (!column) {
      return
    }

    const index = buttons(column).indexOf(target)
    const step = event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 1
    let next: HTMLButtonElement | undefined

    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      next = buttons(column)[index + step]
    } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      let adjacent = step < 0 ? column.previousElementSibling : column.nextElementSibling

      while (adjacent && !next) {
        const items = buttons(adjacent)
        next = items[Math.min(index, items.length - 1)]
        adjacent = step < 0 ? adjacent.previousElementSibling : adjacent.nextElementSibling
      }
    }

    if (next) {
      event.preventDefault()
      next.focus()
    }
  }

  function plan(date: string) {
    settings("slotDate", date)
    go("02.02")
  }

  return (
    <>
      {moving && <Reschedule visibility={visibility} posts={[moving.post]} initial={moving.initial} onClose={close} />}
      {short && (
        <div className="flex gap-3 items-center min-[1281px]:pt-2 min-[1281px]:pb-1">
          <Tabs value={content} onValueChange={setContent}>
            <TabsList
              variant="line"
              className="gap-10 pl-0 [&_button]:w-[88px] [&_button]:px-0 [&_button]:justify-start [&_button]:text-muted-foreground [&_button]:data-active:font-semibold"
            >
              {["All content", "Social posts", "Articles", "Day notes"].map((item) => (
                <TabsTrigger value={item} key={item} className="data-active:text-primary after:bg-primary">
                  {item}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <div className="grow" />
          <Button
            variant="outline"
            disabled={!offset}
            size="icon-sm"
            aria-label="Show earlier days"
            onClick={() => setOffset(offset - 1)}
          >
            <ChevronLeft />
          </Button>
          <small aria-live="polite" aria-atomic="true" className="w-28 text-center">
            {weekday(visible[0])} to {weekday(visible[4])}
          </small>
          <Button
            size="icon-sm"
            variant="outline"
            disabled={offset >= 2}
            aria-label="Show later days"
            onClick={() => setOffset(offset + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
      )}
      <div className={containerStyle}>
        <div className="min-w-0">
          {month && (
            <div className="grid grid-cols-7 items-center h-[52px] text-center text-muted-foreground text-[13px] [&>b]:font-semibold">
              {days.slice(0, 7).map((d) => (
                <b key={d.getDay()}>{d.toLocaleDateString("en-US", { weekday: "short" })}</b>
              ))}
            </div>
          )}
          <div
            className={
              "grid overflow-hidden divide-x " +
              (hourly ? "" : "border ") +
              columns +
              (compact ? " max-[1281px]:-mt-px max-[1281px]:ml-[9px] max-[1281px]:mr-3" : "") +
              (short ? " min-[1281px]:-ml-5 min-[1281px]:mr-0.5 border-transparent divide-transparent" : "")
            }
          >
            {hourly && (
              <div className={withNotes ? "pt-[118px]" : "pt-[78px]"}>
                {Array.from({ length: last - first + 1 }, (_, i) => (
                  <div className="relative h-[66px] px-0.5 text-xs text-muted-foreground" key={i}>
                    {first + i === now.getHours() && days.some((d) => localDate(d) === current) && (
                      <span
                        className="absolute z-10 -left-1 w-[73px] text-center py-1 rounded-md bg-red-50 text-red-700 font-semibold"
                        style={{ top: Math.min(36, Math.max(14, now.getMinutes() * 1.1 - 9)) }}
                      >
                        {now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                      </span>
                    )}
                    <span className="relative -top-2.5">
                      {new Date(2000, 0, 1, first + i).toLocaleTimeString("en-US", { hour: "numeric" })}
                    </span>
                  </div>
                ))}
              </div>
            )}
            {calendar.map(({ day, date, list, groups }, indexOfDay) => {
              const hovered = target.startsWith(date)
              const heading = date === current ? "text-primary font-semibold" : "font-semibold"

              const outsideMonth =
                month && day.getMonth() !== days[14].getMonth() ? "bg-muted text-muted-foreground " : ""

              const candidates = short ? gaps.filter((c) => !list.some((p) => p.workspaceId === c.id)) : []

              const suggestion =
                candidates.length && date >= current ? candidates[indexOfDay % candidates.length] : undefined

              const placement = hourly ? hourlyPlacement(groups, first) : []
              const canOpenDay = (hourly || month) && workspaces.length === 1 && list.length > 0

              return (
                <section
                  {...dropProps(date)}
                  data-planner-day={date}
                  aria-label={day.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
                  className={
                    "group/day min-w-0 border-b transition-colors motion-reduce:transition-none " +
                    (hovered ? "ring-2 ring-inset ring-primary bg-secondary " : "") +
                    (date === current && !short ? "bg-primary/5 " : outsideMonth) +
                    dayStyle
                  }
                  key={date}
                >
                  <div
                    className={
                      "flex gap-1 items-center justify-between " +
                      (month
                        ? "h-7 pl-2 text-[13px]"
                        : "h-12 border-b " +
                          (compact
                            ? "sticky top-0 z-10 -mx-[5px] pl-2.5 pr-6 " +
                              (date === current ? "bg-secondary" : "bg-background")
                            : "pl-0.5 pr-2 text-[15px]")) +
                      (hourly ? " relative h-[78px] pb-6 justify-center" : "")
                    }
                  >
                    <b
                      className={
                        date === current && month
                          ? "size-6 -ml-2 inline-grid place-items-center rounded-full text-primary-foreground bg-primary"
                          : heading
                      }
                    >
                      {canOpenDay ? (
                        <Button
                          className="h-auto p-0 font-semibold text-inherit"
                          variant="ghost"
                          aria-label={"Open " + weekday(day) + " schedule"}
                          onClick={() => edit(list[0], "02.15")}
                        >
                          {month ? day.getDate() : weekday(day)}
                        </Button>
                      ) : (
                        <>{month ? day.getDate() : weekday(day)}</>
                      )}
                    </b>
                    {compact ? (
                      <small>{list.length}</small>
                    ) : (
                      <Button
                        aria-label={"Plan a post for " + date}
                        className={
                          (hourly ? "absolute right-1 " : "text-primary [&>svg]:size-4 ") +
                          (hourly || (month && (list.length > 0 || date < current))
                            ? "opacity-0 group-hover/day:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
                            : "")
                        }
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => plan(date)}
                      >
                        <Plus />
                      </Button>
                    )}
                  </div>
                  <div className={withNotes ? "h-10 overflow-y-auto" : "contents"}>
                    {(!short || content === "All content" || content === "Day notes") &&
                      notes
                        .filter((n) => n.date === date)
                        .map((n) => (
                          <Button
                            key={n.id}
                            className={"max-w-full " + colors[n.color]}
                            variant="secondary"
                            onClick={() => {
                              settings("editNote", n.id)
                              go("02.10")
                            }}
                          >
                            <span className="truncate">{n.title}</span>
                          </Button>
                        ))}
                  </div>
                  <div data-planner-hours={hourly ? "" : undefined} className={slotsStyle}>
                    {hovered && hourly && (
                      <div
                        className="absolute inset-x-0 z-20 border-t-2 border-primary pointer-events-none"
                        style={{ top: hourPosition(Number(target.slice(11, 13)), first, Number(target.slice(14))) }}
                      >
                        <Badge className="rounded-md">
                          {new Date(target).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                        </Badge>
                      </div>
                    )}
                    {hourly &&
                      Array.from({ length: last - first + 1 }, (_, i) => (
                        <div key={i} className="relative border-t col-start-1" style={{ gridRow: i + 1 }}>
                          {date === current && first + i === now.getHours() && (
                            <span
                              className="absolute border-t-2 border-red-600 w-full z-10 pointer-events-none before:absolute before:size-2 before:bg-red-600 before:-left-1 before:-top-[5px] before:rounded-full"
                              style={{ top: (now.getMinutes() / 60) * 100 + "%" }}
                            />
                          )}
                        </div>
                      ))}
                    {hourly && !list.length && date >= current && (
                      <Button
                        variant="secondary"
                        className="mx-2 mt-2 justify-start text-[13px] font-semibold"
                        style={{ gridColumn: 1, gridRow: 10 - first }}
                        onClick={() => plan(date)}
                        aria-label={"Add post for " + weekday(day)}
                      >
                        <Plus /> Add post
                      </Button>
                    )}
                    {groups.map((group, index) => {
                      const p = group[0],
                        name = nameOf(p.workspaceId)

                      const stack = group.length > 1
                      const position = placement[index]
                      const tall = position?.tall
                      const hourlyHeight = tall ? "h-full py-2 gap-1 " : "h-full py-1 "
                      const FormatIcon = { Text: Type, Article: Newspaper, Social: Image }[p.format]

                      const time = new Date(p.date).toLocaleTimeString("en-US", {
                        hour: "numeric",
                        minute: !hourly && !short && p.date.endsWith(":00") ? undefined : "2-digit"
                      })

                      const surface = calendarCardStyle(p, month || hourly, compact)

                      const body = stack ? (
                        <Button
                          data-slot-card=""
                          onKeyDownCapture={navigateCard}
                          aria-label={
                            (hourly ? weekday(day) + " at " + dayHour(p.date) : time) + " / " + group.length + " posts"
                          }
                          className={
                            "w-full flex-col gap-1 px-2 items-start bg-[#133930] text-white " +
                            (hourly ? "h-full" : "h-[66px] max-[1281px]:h-[60px] min-[1152px]:max-[1281px]:h-[63px]")
                          }
                          onClick={() => edit(p, compact ? "02.14" : "02.06")}
                        >
                          <span className="flex w-full justify-between">
                            <b>{hourly ? dayHour(p.date) : time}</b>
                            <ArrowRight />
                          </span>
                          <span className="flex items-center justify-between w-full">
                            <span>
                              {group.length}{" "}
                              {new Set(group.map((post) => post.workspaceId)).size === group.length
                                ? "workspaces"
                                : "posts"}
                            </span>
                            <span
                              aria-hidden="true"
                              className="flex -space-x-1 max-[1281px]:hidden [&>span]:size-5 [&_svg]:size-3"
                            >
                              {[...new Set(group.map((post) => post.workspaceId))].slice(0, 3).map((workspaceId) => (
                                <Face key={workspaceId} name={nameOf(workspaceId)} />
                              ))}
                            </span>
                          </span>
                        </Button>
                      ) : (
                        <PostPopover
                          post={p}
                          calendar={{
                            open: active === p.id,
                            onOpenChange: (open) => togglePreview(p.id, open),
                            onBrowse: cards.length > 1 ? browse : undefined
                          }}
                          trigger={
                            <Button
                              {...dragProps(p)}
                              data-slot-card=""
                              onKeyDownCapture={navigateCard}
                              aria-description={[name, weekday(day), time, p.status, ...p.channels].join(", ")}
                              aria-label={p.title}
                              variant="outline"
                              className={
                                "flex flex-col w-full min-w-0 items-start whitespace-normal text-left overflow-hidden aria-expanded:ring-2 aria-expanded:ring-primary [&[draggable]]:cursor-grab [&_img]:pointer-events-none " +
                                cardStyle +
                                (hourly ? hourlyHeight : "") +
                                surface
                              }
                            >
                              {!month && !hourly && (
                                <span
                                  className={
                                    compact
                                      ? "flex gap-1 items-center w-full shrink-0 min-h-5"
                                      : "flex gap-1.5 items-center w-full shrink-0 min-h-5"
                                  }
                                >
                                  <span
                                    className={
                                      compact
                                        ? "inline-flex shrink-0 [&>span]:size-[21px] [&_svg]:size-[13px]"
                                        : "inline-flex shrink-0"
                                    }
                                  >
                                    <Face name={name} />
                                  </span>
                                  <span
                                    className={
                                      short
                                        ? "truncate text-[13px] font-semibold"
                                        : "truncate text-xs max-[1152px]:text-[11px] text-muted-foreground font-medium"
                                    }
                                  >
                                    {compact ? name.split(" ")[0] : name}
                                  </span>
                                  {compact && (
                                    <span className="ml-auto shrink-0">
                                      <PostMarker status={p.status} subtle />
                                    </span>
                                  )}
                                </span>
                              )}
                              {hourly && p.asset && (tall || position.height >= 64) && (
                                <span className={tall ? "w-full h-[46px] shrink-0" : "w-full h-6 shrink-0"}>
                                  <Artwork post={p} cover />
                                </span>
                              )}
                              {short && p.asset && (
                                <span className="w-[calc(100%+2px)] -mx-px h-[91px] mt-0.5 shrink-0 [&_img]:rounded-md">
                                  <Artwork post={p} cover />
                                </span>
                              )}
                              <span
                                className={
                                  "flex items-center gap-1 w-full shrink-0 text-xs min-[1152px]:text-[13px] " +
                                  titleStyle(p, short, month)
                                }
                              >
                                {month && (
                                  <>
                                    <FormatIcon aria-hidden="true" size={13} />
                                    <span className="font-normal">{time.replace(" AM", "a").replace(" PM", "p")}</span>
                                  </>
                                )}
                                {position?.tight && <span className="shrink-0 text-[10px]">{time}</span>}
                                <span className="truncate">{p.title}</span>
                              </span>
                              {short && !p.asset && (
                                <span
                                  className={
                                    "text-muted-foreground text-[13px] font-normal leading-[18px] " +
                                    (p.format === "Article" ? "line-clamp-2 mt-7" : "line-clamp-3 mt-6")
                                  }
                                >
                                  {p.body}
                                </span>
                              )}
                              {!month && !position?.tight && (
                                <span
                                  className={
                                    "mt-auto flex shrink-0 items-center w-full leading-tight text-muted-foreground " +
                                    (short
                                      ? "text-xs border-t pt-2 gap-1 max-[1300px]:text-[11px] whitespace-nowrap"
                                      : "text-[11px] gap-1")
                                  }
                                >
                                  {time}
                                  {short ? (
                                    <>
                                      <span className="min-w-0 overflow-hidden [&_[data-slot=badge]]:bg-transparent [&_[data-slot=badge]]:text-[11px] [&_[data-slot=badge]]:px-1 [&_svg]:size-[14px]">
                                        {p.format === "Article" && p.status === "Draft" ? (
                                          <span className="flex gap-2 items-center text-[11px] text-amber-900 dark:text-amber-300">
                                            <PostMarker status={p.status} subtle />
                                            Blog draft
                                          </span>
                                        ) : (
                                          <Status post={p} />
                                        )}
                                      </span>
                                      <span
                                        className={
                                          p.status === "Changes requested" ||
                                          (p.format === "Article" && p.status === "Draft")
                                            ? "hidden"
                                            : "ml-auto max-[1200px]:hidden"
                                        }
                                      >
                                        <Channels names={p.channels.slice(0, 2)} />
                                      </span>
                                    </>
                                  ) : (
                                    (p.video || p.format !== "Social") &&
                                    !hourly && (
                                      <span
                                        className={
                                          p.format === "Article" ? "ml-auto text-amber-800" : "ml-auto text-primary"
                                        }
                                      >
                                        {p.video ? "Video" : formatLabel(p.format)}
                                      </span>
                                    )
                                  )}
                                </span>
                              )}
                            </Button>
                          }
                        />
                      )

                      return (
                        <div
                          key={p.id}
                          className={hourly ? "absolute inset-x-[5px] min-w-0 z-[1]" : "min-w-0"}
                          style={
                            position
                              ? {
                                  top: position.start,
                                  height: position.height
                                }
                              : undefined
                          }
                        >
                          {body}
                        </div>
                      )
                    })}
                  </div>
                  {short && !notes.some((n) => n.date === date) && content === "Day notes" && (
                    <p className="text-center text-sm text-muted-foreground">No notes</p>
                  )}
                  {(compact || (short && (suggestion || list.length === 0) && content !== "Day notes")) && (
                    <Button
                      className={
                        compact
                          ? "w-full text-primary text-xs font-semibold"
                          : "w-full h-[98px] border border-dashed border-primary/30 justify-start text-primary font-semibold rounded-[11px]"
                      }
                      variant={compact ? "ghost" : "secondary"}
                      onClick={() => {
                        if (suggestion && !data.selected) {
                          select(suggestion.id)
                        }

                        plan(date)
                      }}
                    >
                      {suggestion ? (
                        <span className="grid gap-4 text-left min-w-0">
                          <span className="text-foreground truncate">{suggestion.name}</span>
                          <span className="flex gap-2 items-center">
                            <Plus />
                            Plan a post
                          </span>
                        </span>
                      ) : (
                        <>
                          <Plus />
                          Plan a post
                        </>
                      )}
                    </Button>
                  )}
                </section>
              )
            })}
          </div>
          {month && <Legend />}
        </div>
        {month && (
          <aside className="grid content-start gap-5 min-w-0 border-l pl-[19px] pr-[13px] pt-4">
            <div className="flex items-center justify-between">
              <h2 className="text-[17px] font-bold">Unscheduled</h2>
              <Badge variant="secondary" className="h-[25px] min-w-8 mr-8 rounded-md">
                {drafts.length}
              </Badge>
            </div>
            <div className="grid gap-3.5 mt-0.5 mb-[22px] max-h-[446px] overflow-y-auto">
              {drafts.length ? (
                <ResultPages items={drafts} label="Unscheduled drafts">
                  {(page) =>
                    page.map((p) => (
                      <Button
                        {...dragProps(p)}
                        variant="ghost"
                        key={p.id}
                        className="h-auto py-2 px-0 text-left gap-3 min-w-0 justify-start [&[draggable]]:cursor-grab [&_img]:pointer-events-none"
                        onClick={() => edit(p, canEditPost(account.session, p.status) ? undefined : "02.09")}
                      >
                        <span className="h-[62px] w-[54px] shrink-0 [&>span]:bg-secondary [&>span]:text-primary [&>span]:ring-0">
                          <Artwork post={p} cover />
                        </span>
                        <span className="grid min-w-0 gap-5">
                          <span className="truncate text-[13px] font-semibold">{p.title}</span>
                          <Channels names={p.channels} limit={3} />
                        </span>
                        {dragProps(p).draggable && <GripVertical className="ml-auto text-muted-foreground" />}
                      </Button>
                    ))
                  }
                </ResultPages>
              ) : (
                <p>No unscheduled drafts.</p>
              )}
            </div>
            {canManage(account.session) && (
              <Button
                variant="outline"
                onClick={() => {
                  settings("editNote", "")
                  go("02.10")
                }}
              >
                <NotebookPen />
                Add a day note
              </Button>
            )}
            <div className="p-3.5 min-h-[107px] border rounded-xl grid gap-2 mt-5">
              <small>This week</small>
              <strong>
                {planned} of {goal} posts planned
              </strong>
              {goal > 0 && (
                <Progress aria-label="Posts planned this week" value={Math.min(100, (planned * 100) / goal)} />
              )}
            </div>
            <Button variant="ghost" onClick={() => go("04.01")}>
              Writing schedule
            </Button>
          </aside>
        )}
      </div>
      {!month && (
        <section className="grid gap-1 pt-1">
          {compact && <Legend compact />}
          {(!short || content !== "Day notes") && <h2>Other dates and unscheduled drafts</h2>}
          <ResultPages items={posts.filter((p) => !dates.has(p.date.slice(0, 10)))} label="Other posts">
            {(page) =>
              page.map((p) => (
                <PostRow key={p.id} post={p} view={canEditPost(account.session, p.status) ? undefined : "02.09"} />
              ))
            }
          </ResultPages>
        </section>
      )}
    </>
  )
}

function Legend({ compact = false }: { compact?: boolean }) {
  const { now, data } = useOrganization()

  return (
    <div
      className={
        "flex flex-wrap gap-y-2 items-center mb-6 [&_small]:font-medium " +
        (compact ? "mt-1 min-[1281px]:mt-4 max-[1281px]:mx-[9px]" : "mt-6 px-2")
      }
    >
      {["Published", "Scheduled", "In review", "Draft", ...(compact ? ["Changes requested"] : [])].map((status) => (
        <small
          key={status}
          className={
            status === "Draft" || status === "Changes requested"
              ? "min-w-24 text-[13px] min-[1152px]:min-w-28"
              : "min-w-[122px] min-[1152px]:min-w-[138px] text-[13px]"
          }
        >
          <PostMarker status={status} subtle label={status === "Changes requested" ? "Changes" : status} />
        </small>
      ))}
      <small className="ml-auto mr-5">
        {compact ? "Press M on a post to reschedule." : zoneName(now, workspaceZone(data.preferences, data.selected))}
      </small>
    </div>
  )
}

function dayHour(date: string) {
  return new Date(date).toLocaleTimeString("en-US", { hour: "numeric" })
}

function groupSlots(posts: Post[], hourly: boolean) {
  return [...groupPosts(posts, (post) => slotKey(post.date, hourly)).values()]
}

function calendarCardStyle(post: Post, fill: boolean, compact: boolean) {
  if (fill) {
    return statusColor[post.status]
  }

  const base = " shadow-none data-popup-open:ring-1 data-popup-open:ring-primary "

  if (compact) {
    const selected = base + "data-popup-open:bg-secondary "

    if (post.format === "Article") {
      return selected + "bg-orange-50/60 dark:bg-amber-950/40"
    }

    return selected + (post.video || post.format === "Text" ? "bg-secondary/45" : "")
  }

  if (post.format === "Article" && !post.asset) {
    return base + "bg-orange-50/50 dark:bg-amber-950/40 border-orange-200/70 text-amber-950 dark:text-amber-100"
  }

  return base
}

function titleStyle(post: Post, short: boolean, month: boolean) {
  if (!short) {
    return month ? "font-medium" : "font-semibold"
  }

  if (post.format === "Article" && !post.asset) {
    return "font-serif text-[19px] min-[1152px]:text-[19px] leading-6 mt-2 font-semibold [&>span]:whitespace-normal [&>span]:line-clamp-2"
  }

  return post.asset ? "font-semibold min-[1152px]:text-sm" : "font-semibold min-[1152px]:text-[15px] mt-1"
}

function formatLabel(format: Post["format"]) {
  return format === "Article" ? "Blog" : format
}
