import { usePreference } from "@buildkitgg/react-preferences"
import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuItem,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem
} from "@buildkitgg/shadcn/dropdown-menu"
import { Input } from "@buildkitgg/shadcn/input"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import {
  Plus,
  CalendarDays,
  ChevronRight,
  ChevronLeft,
  ListFilter,
  ArrowRight,
  Rows3,
  Rows2,
  Search,
  NotebookText,
  Type,
  X
} from "lucide-react"
import { useState } from "react"
import { canEditPost } from "../compose/usePostAccess"
import { useOrganization } from "../context"
import { workspaceZone } from "../domain/clock.ts"
import { monthDay, zoneName } from "../domain/dates"
import { canManage } from "../domain/identity"
import { postLabels } from "../domain/labels"
import { statuses } from "../domain/model"
import { plusDays, localDate, monday } from "../domain/posts"
import { matchesAccount } from "../domain/scheduling"
import { Choice } from "../ui/Choice"
import { EmptyState } from "../ui/EmptyState"
import { ResultPages } from "../ui/ResultPages"
import { Status } from "../ui/Status"
import { WorkspacePicker } from "../ui/WorkspacePicker"
import { AccountFilter } from "./AccountFilter"
import { weekWindow } from "./calendar"
import { Channels } from "./Channels"
import { DayNote } from "./DayNote"
import { DayPlan } from "./DayPlan"
import { Feed } from "./Feed"
import { Ideas } from "./Ideas"
import { MissedTime } from "./MissedTime"
import { PlannerGrid } from "./PlannerGrid"
import { PostDetails } from "./PostDetails"
import { PostList } from "./PostList"
import { SavedSchedule } from "./SavedSchedule"
import { prefs } from "./viewPreference"

const writingActions = new Map([
  ["In review", "Review"],
  ["Draft", "Open draft"]
])

const articleRoutes = new Map([
  ["In review", "04.04"],
  ["Published", "04.07"],
  ["Scheduled", "04.06"]
])

const textRoutes = new Map([["In review", "07.02"]])

export function Planning({ parent }: { parent?: string }) {
  const { id, posts, now, edit, go, open, weekOffset, changeWeek, requested, settings, account, data } =
    useOrganization()

  const [label, setLabel] = useState("All labels")
  const [accountId, setAccountId] = useState("")
  const [view, setView] = usePreference(prefs, "view")

  const [monthOffset, changeMonth] = useState(0),
    [q, setQ] = useState(""),
    [status, setStatus] = useState("All statuses")

  const [format, setFormat] = useState("All formats")
  const [platform, setPlatform] = useState("All channels")
  const [filters, setFilters] = useState(false)

  const density = new Map([
    ["02.05", "Exact times"],
    ["02.13", "Compact"],
    ["02.01", "Comfortable"]
  ])

  const pages = new Map([
    ["02.04", "Month"],
    ["04.02", "Month"],
    ["04.01", "List"],
    ["02.07", "List"],
    ["02.08", "Feed"],
    ["02.05", "Week"],
    ["02.13", "Week"]
  ])

  const focused = ["16.11", "16.12"].includes(requested)
  const current = focused ? "Week" : pages.get(id) || view || "Week"
  const compact = focused || id === "02.13"
  const writing = id === "04.01"
  const feed = current === "Feed"
  const [densityChoice, setDensityChoice] = useState(writing || feed ? "Comfortable" : "Compact")
  const dense = densityChoice === "Compact"
  const list = current === "List"
  const comfortable = current === "Week" && !compact && id !== "02.05" && !writing
  const [windowStart, showWindow] = useState<number>()

  function navigate(period: number, today = false) {
    showWindow(today ? Math.min(2, (now.getDay() + 6) % 7) : undefined)
    move(period)
  }

  const [content, setContent] = useState("All content")
  const month = current === "Month"
  const byMonth = month || list || feed
  const offset = byMonth ? monthOffset : weekOffset
  const move = byMonth ? changeMonth : changeWeek

  const start = byMonth
    ? monday(new Date(now.getFullYear(), now.getMonth() + offset, 1))
    : plusDays(monday(now), offset * 7)

  const monthEnd = new Date(now.getFullYear(), now.getMonth() + monthOffset + 1, 0)

  const monthDays =
    Math.ceil(
      (monthEnd.getDate() + ((new Date(now.getFullYear(), now.getMonth() + monthOffset, 1).getDay() + 6) % 7)) / 7
    ) * 7

  const days = Array.from({ length: byMonth ? monthDays : 7 }, (_, i) => plusDays(start, i))

  const weekTitle =
    days[0].toLocaleDateString("en-US", {
      month:
        days[0].getMonth() !== days[6].getMonth() || days[0].toLocaleDateString("en-US", { month: "long" }).length > 7
          ? "short"
          : "long",
      day: "numeric"
    }) +
    "–" +
    (days[0].getMonth() === days[6].getMonth() ? days[6].getDate() : monthDay(days[6]))

  const accounts = data.accounts.filter(
    (a) =>
      (!data.selected || data.selected === a.workspaceId) &&
      (!feed || platform === "All channels" || a.platform === platform)
  )

  const destination = accounts.find((a) => a.id === accountId)
  const labels = [...new Set(posts.filter((p) => !feed || p.format !== "Article").flatMap(postLabels))].sort()
  const activeLabel = labels.includes(label) ? label : "All labels"

  const activeFilters = [
    format !== "All formats",
    status !== "All statuses",
    activeLabel !== "All labels",
    !!destination,
    platform !== "All channels",
    !!q
  ].filter(Boolean).length

  const visibleMonth = localDate(days[14] ?? days[0]).slice(0, 7)
  const query = q.toLowerCase()

  const selectionKey = JSON.stringify([
    data.selected,
    visibleMonth,
    format,
    status,
    activeLabel,
    destination?.id,
    platform
  ])

  const pageKey = JSON.stringify([selectionKey, query])

  const filtered = posts.filter(
    (p) =>
      (!list || !p.date || p.date.startsWith(visibleMonth)) &&
      (format === "All formats" || p.format === format) &&
      (!comfortable ||
        content === "All content" ||
        (content === "Articles" && p.format === "Article") ||
        (content === "Social posts" && p.format !== "Article")) &&
      (!feed ||
        (p.format !== "Article" &&
          (platform === "All channels" || p.channels.includes(platform)) &&
          p.date.startsWith(visibleMonth))) &&
      (!destination || matchesAccount(p, destination, accounts)) &&
      (activeLabel === "All labels" || postLabels(p).includes(activeLabel)) &&
      (status === "All statuses" || p.status === status) &&
      (!query || (p.title + " " + p.body).toLowerCase().includes(query)) &&
      (id !== "04.01" || p.format !== "Social")
  )

  const weekLayout = compact ? "Compact" : (density.get(id) ?? "Comfortable")
  const narrowed = activeFilters > 0 || (comfortable && content !== "All content")
  const layoutName = current === "Week" ? weekLayout : densityChoice

  function resetFilters() {
    setAccountId("")
    setFormat("All formats")
    setContent("All content")
    setQ("")
    setStatus("All statuses")
    setPlatform("All channels")
    setLabel("All labels")
  }

  function switchView(v: string) {
    resetFilters()
    setFilters(false)
    setDensityChoice(v === "Feed" ? "Comfortable" : "Compact")
    setView(v)

    if (v === "Month" || v === "List" || v === "Feed") {
      changeMonth(0)
    } else {
      changeWeek(0)
    }

    go("02.01")
  }

  const layout = (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            className={
              compact
                ? "min-w-[110px] font-semibold"
                : "min-[1350px]:w-36 min-[1350px]:ml-[15px] min-[1350px]:text-[13px] min-[1350px]:font-semibold min-[1350px]:grid min-[1350px]:grid-cols-[1rem_1fr]"
            }
            aria-label={current + " layout"}
          />
        }
      >
        {layoutName === "Compact" ? <Rows3 /> : <Rows2 />}
        {layoutName}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup
          value={layoutName}
          onValueChange={(v) => {
            if (current !== "Week") {
              setDensityChoice(v)

              return
            }

            changeWeek(offset)
            setView("Week")
            setFormat("All formats")
            go([...density].find(([, name]) => name === v)?.[0] ?? "02.01")
          }}
        >
          {(current === "Week" ? [...density.values()] : ["Compact", "Comfortable"]).map((name) => (
            <DropdownMenuRadioItem key={name} value={name}>
              {name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {compact && <DropdownMenuItem onClick={() => switchView("Feed")}>Feed</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  )

  const dayNote = canManage(account.session) && (
    <Button
      variant="outline"
      onClick={() => {
        settings("editNote", "")
        go("02.10")
      }}
    >
      <Plus />
      Day note
    </Button>
  )

  const writingLink = (
    <Button variant="ghost" onClick={() => go("04.01")}>
      Writing schedule
    </Button>
  )

  if (["02.02", "02.06", "02.14", "02.15"].includes(id)) {
    return <DayPlan mode={id} />
  }

  if (id === "02.03") {
    return <Ideas />
  }

  if (id === "02.09") {
    return <PostDetails parent={parent ?? "02.04"} />
  }

  if (id === "02.10") {
    return <DayNote />
  }

  if (id === "02.11") {
    return <SavedSchedule parent={parent ?? "02.04"} />
  }

  if (id === "02.12") {
    return <MissedTime parent={parent ?? "01.03"} />
  }

  return (
    <>
      <div
        className={
          "flex items-center gap-2 flex-wrap [&_button]:font-semibold [&_button]:text-[13px] " +
          (compact
            ? "gap-[11px] pt-3 min-[1281px]:pt-[9px] max-[1281px]:pl-[9px] max-[1281px]:pr-[15px] min-[1281px]:-mr-[9px]"
            : "pt-3")
        }
      >
        <h1
          className={
            "font-bold max-[1400px]:text-2xl " +
            (compact
              ? "min-[1024px]:min-w-[172px] min-[1281px]:text-[28px]"
              : "min-[1024px]:min-w-[167px] min-[1401px]:text-[29px] leading-10")
          }
        >
          {byMonth || id === "02.05"
            ? days[byMonth ? 14 : 3].toLocaleString("en-US", {
                month: days[byMonth ? 14 : 3].toLocaleString("en-US", { month: "long" }).length > 7 ? "short" : "long",
                year: "numeric"
              })
            : weekTitle}
        </h1>
        <div className={"flex items-center gap-[7px] [&_button]:size-[34px] " + (compact ? "-mr-[3px]" : "")}>
          <Button
            size="icon"
            variant="outline"
            aria-label={byMonth ? "Previous month" : "Previous week"}
            onClick={() => navigate(offset - 1)}
          >
            <ChevronLeft />
          </Button>
          <Button
            size="icon"
            variant="outline"
            aria-label={byMonth ? "Next month" : "Next week"}
            onClick={() => navigate(offset + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
        <Button
          className={compact ? "min-w-[83px]" : "min-w-[73px]"}
          variant="outline"
          onClick={() => navigate(0, true)}
        >
          Today
        </Button>
        {!compact && layout}
        <div className="grow" />
        <Tabs value={current} onValueChange={switchView}>
          <TabsList
            className={
              "bg-foreground/5 [&_button:not([data-active])]:font-medium " +
              (compact ? "min-[1024px]:w-[234px]" : "min-[1400px]:w-[326px] min-[1400px]:mr-2")
            }
          >
            {(compact ? ["Month", "Week", "List"] : ["Month", "Week", "List", "Feed"]).map((k) => (
              <TabsTrigger key={k} value={k}>
                {k}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {compact ? (
          layout
        ) : (
          <Button
            className="min-[1400px]:min-w-[102px] min-[1400px]:mr-1 min-[1400px]:grid min-[1400px]:grid-cols-[1rem_1fr]"
            variant={activeFilters ? "secondary" : "outline"}
            aria-expanded={filters}
            onClick={() => setFilters(!filters)}
          >
            <ListFilter /> Filters {activeFilters > 0 && <span>{activeFilters}</span>}
          </Button>
        )}
        <Button
          className={
            "min-[1281px]:grid min-[1281px]:grid-cols-[1rem_1fr] " +
            (compact ? "min-[1024px]:w-[138px]" : "min-[1400px]:w-[124px]")
          }
          onClick={() => open("format")}
        >
          <Plus />
          New post
        </Button>
      </div>
      {(compact || filters || feed || (list && !writing)) && (
        <div
          className={
            filters
              ? "grid grid-cols-2 min-[750px]:grid-cols-4 min-[1250px]:grid-cols-[1.3fr_1.45fr_1fr_1fr_1fr_auto] gap-3 items-center border-y mt-6 py-4 [&_[data-slot=native-select-wrapper]]:w-full [&_[data-slot=native-select-wrapper]]:max-w-none [&_select]:h-10"
              : "flex gap-3 items-center flex-wrap py-2.5 max-[1281px]:pb-5 " +
                (compact
                  ? "gap-[13px] max-[1281px]:pl-[9px] max-[1281px]:pr-6 max-[1281px]:pt-[13px] [&_select]:w-[159px] [&_select[aria-label=Client]]:w-[154px] [&_select[aria-label='Post_status']]:w-[168px]"
                  : "") +
                (feed ? "border-t mt-7 pt-[18px] pb-3 gap-[18px] [&_select]:h-10 " : "") +
                (list ? "border-t mt-7 pt-5 [&_select]:min-w-[288px]" : "")
          }
        >
          {compact && !filters && account.session?.role !== "Member" && <WorkspacePicker all />}
          {(filters || list) && (
            <div className="relative">
              <Search size={16} className="absolute right-3 top-3 text-muted-foreground pointer-events-none" />
              <Input
                className={filters ? "w-full h-10 pr-10" : "w-[310px] h-10 pr-10"}
                placeholder="Find a post"
                aria-label="Search posts"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
          )}
          {filters && <AccountFilter accounts={accounts} value={destination?.id ?? ""} onChange={setAccountId} />}
          {feed && (
            <div className={filters ? undefined : "[&_select]:w-[220px]"}>
              <Choice
                label="Platform"
                value={platform}
                onChange={(value) => {
                  setPlatform(value)
                  setAccountId("")
                }}
                options={[
                  "All channels",
                  ...new Set(posts.filter((p) => p.format !== "Article").flatMap((p) => p.channels))
                ]}
              />
            </div>
          )}
          {(feed || filters) && (
            <div className={filters ? undefined : "[&_select]:w-[190px]"}>
              <Choice label="Post label" value={activeLabel} onChange={setLabel} options={["All labels", ...labels]} />
            </div>
          )}
          {!feed && !writing && (compact || filters) && (
            <Choice
              label="Format"
              value={format}
              options={["All formats", "Social", "Text", "Article"]}
              onChange={setFormat}
            />
          )}
          {list && !filters && <div className="grow" />}
          {(compact || filters || list) && (
            <Choice label="Post status" value={status} options={["All statuses", ...statuses]} onChange={setStatus} />
          )}
          <div className={compact || filters ? "flex gap-2" : "hidden"}>
            {filters && filtered.length > 0 && (
              <Button
                variant="ghost"
                disabled={!activeFilters}
                size="icon"
                title="Clear filters"
                aria-label="Clear filters"
                onClick={resetFilters}
              >
                <X />
              </Button>
            )}
            {compact && (
              <Button
                variant={activeFilters ? "secondary" : "outline"}
                size="icon"
                aria-label="Filters"
                aria-expanded={filters}
                onClick={() => setFilters(!filters)}
              >
                <ListFilter />
              </Button>
            )}
          </div>
          {compact && !filters && (
            <small
              className="ml-auto flex gap-9 items-center text-sm pr-8"
              title={Intl.DateTimeFormat().resolvedOptions().timeZone}
            >
              <strong className="text-foreground font-semibold">
                {filtered.filter((p) => days.some((day) => p.date.startsWith(localDate(day)))).length} posts this week
              </strong>
              <span>{zoneName(start, workspaceZone(data.preferences, data.selected))}</span>
            </small>
          )}
        </div>
      )}
      {id === "02.05" && (
        <div className="flex items-center gap-8 border-t mt-7 pt-4 [&_button]:w-[132px] [&_button]:text-[13px] [&_button]:font-semibold">
          <h2 className="grow font-bold">{weekTitle}</h2>
          {dayNote}
          <small className="w-[230px] text-center">
            {zoneName(start, workspaceZone(data.preferences, data.selected))}
          </small>
        </div>
      )}
      {writing ? (
        <section className="space-y-6 mt-7 pt-5 border-t">
          <ResultPages
            key={pageKey}
            label="Writing schedule pages"
            renderHeader={(controls) => (
              <div className="flex flex-wrap gap-4 items-center pb-3 [&_select]:w-[280px] [&_select]:h-10">
                <h2 className="text-xl grow">Writing schedule</h2>
                {controls}
                <Choice
                  label="Writing format"
                  value={format === "All formats" ? "Blog and text posts" : format}
                  options={["Blog and text posts", "Article", "Text"]}
                  onChange={(v) => setFormat(v === "Blog and text posts" ? "All formats" : v)}
                />
              </div>
            )}
            items={filtered.toSorted((a, b) => {
              const rank = (date: string) => {
                if (!date) {
                  return 1
                }

                return date.slice(0, 10) >= localDate(now) ? 0 : 2
              }

              return rank(a.date) - rank(b.date) || a.date.localeCompare(b.date)
            })}
          >
            {(page) =>
              page.map((p, i, rows) => (
                <div key={p.id} className="space-y-3">
                  {(i === 0 || p.date.slice(0, 10) !== rows[i - 1].date.slice(0, 10)) && (
                    <small className="flex gap-3">
                      {p.date ? (
                        <>
                          {new Date(p.date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                          <span>{new Date(p.date).toLocaleDateString("en-US", { weekday: "long" })}</span>
                        </>
                      ) : (
                        "Unscheduled"
                      )}
                    </small>
                  )}
                  <div
                    className={
                      "grid grid-cols-[auto_minmax(0,1fr)_8rem_6.75rem_auto] gap-[22px] border rounded-xl items-center " +
                      (dense ? "p-3" : "min-h-28 pl-[17px] pr-6 py-4")
                    }
                  >
                    <span className="size-11 rounded-lg bg-secondary grid place-items-center text-primary self-start mt-1">
                      {p.format === "Article" ? <NotebookText size={16} /> : <Type size={16} />}
                    </span>
                    <div className="min-w-0 self-start">
                      <h2 className="truncate text-[17px]">{p.title}</h2>
                      <p
                        className={dense ? "truncate text-muted-foreground" : "line-clamp-2 mt-2 text-muted-foreground"}
                      >
                        {p.format === "Article" ? p.body.split("\n\n")[0] : p.body}
                      </p>
                    </div>
                    {p.format === "Article" ? (
                      <Badge className="h-[25px] w-[100px] rounded-md" variant="secondary">
                        Blog article
                      </Badge>
                    ) : (
                      <Channels names={p.channels} limit={4} />
                    )}
                    <span className="[&_[data-slot=badge]]:rounded-md [&_[data-slot=badge]]:min-w-20 [&_[data-slot=badge]]:h-[25px]">
                      <Status post={p} />
                    </span>
                    <Button
                      className="w-[136px] text-[13px] relative [&>svg]:absolute [&>svg]:left-3 pl-7"
                      variant="outline"
                      onClick={() => {
                        const route = (p.format === "Article" ? articleRoutes : textRoutes).get(p.status)
                        edit(p, canEditPost(account.session, p.status) ? route : "02.09")
                      }}
                    >
                      <ArrowRight />
                      {canEditPost(account.session, p.status)
                        ? (writingActions.get(p.status) ?? "View post")
                        : "View post"}
                    </Button>
                  </div>
                </div>
              ))
            }
          </ResultPages>
        </section>
      ) : (
        <>
          {list && <PostList key={selectionKey} query={query} posts={filtered} dense={dense} />}
          {feed && <Feed key={pageKey} posts={filtered} platform={destination?.platform ?? platform} dense={dense} />}
          {["Week", "Month"].includes(current) && (
            <PlannerGrid
              offset={windowStart ?? weekWindow(weekOffset, now.getDay())}
              setOffset={showWindow}
              days={days}
              posts={filtered}
              month={month}
              dense={dense}
              focused={focused}
              content={content}
              setContent={setContent}
            />
          )}
        </>
      )}
      {!filtered.length && !(comfortable && content === "Day notes") && (
        <EmptyState
          icon={narrowed ? ListFilter : CalendarDays}
          title={narrowed ? "No matching posts" : "No posts in this view"}
          description={narrowed ? "Clear the filters to see more posts." : "Start a draft or choose another date."}
          action={narrowed ? "Clear filters" : "New post"}
          onClick={narrowed ? resetFilters : () => open("format")}
        />
      )}
      {!writing && !month && (
        <div className="flex gap-2">
          {id !== "02.05" && dayNote}
          {writingLink}
        </div>
      )}
    </>
  )
}
