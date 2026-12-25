import { Button } from "@buildkitgg/shadcn/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@buildkitgg/shadcn/table"
import {
  BookOpen,
  Type,
  Plus,
  Check,
  CalendarDays,
  MessageCircle,
  CircleCheck,
  CalendarClock,
  SlidersHorizontal,
  ListChecks,
  Sparkles
} from "lucide-react"
import { useOrganization } from "../context"
import { weekday } from "../domain/dates"
import { weeklyPlan } from "../domain/goals"
import { canManage } from "../domain/identity"
import { localDate, monday, plusDays } from "../domain/posts"
import { Ideas } from "../planner/Ideas"
import { Artwork } from "../ui/Artwork"
import { Face } from "../ui/Face"
import { PostPopover } from "../ui/PostPopover"
import { Activity } from "./Activity"
import { Attention } from "./Attention"
import { Commitments } from "./Commitments"
import { PostMarker } from "./PostMarker"
import { Targets } from "./Targets"
import { WorkspaceHome } from "./WorkspaceHome"

export function Today() {
  const {
    id,
    now,
    go,
    create,
    posts,
    workspaces,
    data,
    account,
    select,
    settings,
    weekOffset: offset
  } = useOrganization()

  const { days, week, rows, progress, statusCounts } = weeklyPlan(
    workspaces,
    posts,
    plusDays(monday(now), 7 * offset),
    now
  )

  if (id === "01.02" || id === "01.07") {
    return <Targets />
  }

  if (id === "01.03") {
    return <WorkspaceHome days={days} />
  }

  if (id === "01.08" || id === "01.15") {
    return <Commitments start={days[0]} />
  }

  if (id === "01.12") {
    return <Activity />
  }

  if (id === "01.09") {
    return <Ideas />
  }

  if (id === "01.10" || id === "01.11") {
    return <Attention />
  }

  const featured = week.findLast(
    (p) =>
      p.status === "In review" &&
      ((id === "01.13" && p.format === "Text") || (id === "01.14" && p.format === "Article"))
  )

  const { percent: pct, total, remaining } = progress

  const weekTitle =
    offset === 0
      ? "This week"
      : new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).formatRange(days[0], days[6])

  const hour = now.getHours()
  const later = hour < 18 ? "Good afternoon" : "Good evening"
  const greeting = hour < 12 ? "Good morning" : later
  const summary = total ? "Enough posts planned" : "No targets set"

  return (
    <>
      <section className="flex gap-3 min-[1281px]:gap-6 items-center bg-[#133930] text-white rounded-2xl px-5 py-3 max-[1281px]:ml-[9px] max-[1281px]:mr-[11px] max-[1281px]:mt-[5px] max-[1281px]:h-[81px] [&_h1]:font-bold max-[1281px]:[&_p]:text-white/75 min-[1281px]:px-6 min-[1281px]:h-[95px] min-[1281px]:-mt-px">
        <div className="min-w-0 grow min-[1281px]:pb-1">
          <h1 className="truncate mb-1 text-[22px] min-[1281px]:text-2xl">
            {data.selected ? workspaces[0]?.name : greeting + ", " + data.displayName.split(" ")[0]}
          </h1>
          <p className="mt-1 text-[13px] min-[1281px]:text-sm text-emerald-50">
            {remaining ? remaining + (remaining === 1 ? " post left to plan" : " posts left to plan") : summary}{" "}
            {offset === 0 ? "this week" : "for this period"}. {statusCounts.get("On hold") ?? 0} on hold.
          </p>
        </div>
        <section
          title="Posts count up to each client’s weekly target."
          className="flex gap-3 items-center min-w-44 min-[1281px]:min-w-[210px] max-[1281px]:gap-4 max-[1281px]:min-w-[179px] max-[1281px]:pt-0.5"
        >
          <div
            className="grid size-[60px] max-[1281px]:size-[50px] place-items-center rounded-full bg-white/25"
            style={{ backgroundImage: "conic-gradient(#82e4c3 " + Math.min(100, pct) + "%, transparent 0)" }}
          >
            <strong className="grid size-12 max-[1281px]:size-10 max-[1281px]:text-[13px] place-items-center rounded-full bg-[#133930]">
              {pct}%
            </strong>
          </div>
          <div>
            <b className="text-xl max-[1281px]:text-[22px]">
              {progress.planned} of {total}
            </b>
            <p className="text-white/80 mt-1.5 text-[13px]">Planned</p>
          </div>
        </section>
        {(
          [
            { name: "Published", Icon: CircleCheck },
            { name: "Scheduled", Icon: CalendarClock },
            { name: "In review", Icon: MessageCircle }
          ] as const
        ).map(({ name, Icon }) => (
          <section
            key={name}
            className="w-[113px] last:max-[1281px]:w-[82px] min-[1281px]:w-[12.8%] min-[1281px]:last:w-[14.3%] min-[1281px]:pl-6 min-[1281px]:border-l border-white/20"
          >
            <b className="flex gap-5 items-center text-2xl max-[1281px]:text-[22px]">
              {statusCounts.get(name) ?? 0}
              <Icon className="text-emerald-200 max-[1281px]:hidden" size={17} />
            </b>
            <p className="text-emerald-50 mt-1.5 text-[13px] max-[1281px]:mt-1">{name}</p>
          </section>
        ))}
      </section>
      <Attention />
      <section className="min-[1281px]:-mt-[3px] min-[1281px]:border min-[1281px]:rounded-xl overflow-hidden max-[1281px]:mx-[9px] [&_button]:font-semibold">
        <div className="flex gap-2 max-[1281px]:gap-[11px] max-[1281px]:pt-1 max-[1281px]:pb-[15px] min-[1281px]:px-5 min-[1281px]:h-[88px] min-[1281px]:pb-3 min-[1281px]:gap-3 [&_button]:relative [&_button_svg]:absolute [&_button_svg]:left-3 [&_button]:shadow-none [&_button]:text-[13px] [&_button]:pl-7 items-center">
          <div className="grow pt-2 max-[1281px]:pt-3">
            <h2 className="text-[19px] font-bold">{weekTitle}</h2>
            <small className="max-[1281px]:hidden">
              Cross-posts count once. Drafts count after you send them for review.
            </small>
          </div>
          <Button variant="outline" className="w-[169px] max-[1281px]:w-[170px]" onClick={() => go("01.08")}>
            <ListChecks />
            All commitments
          </Button>
          <Button className="w-[155px] min-[1281px]:w-[182px]" onClick={() => go("01.09")}>
            <Sparkles />
            Suggest drafts
          </Button>
          {canManage(account.session) && (
            <Button variant="outline" className="w-[138px] min-[1281px]:w-[120px]" onClick={() => go("01.02")}>
              <SlidersHorizontal />
              Edit targets
            </Button>
          )}
          <Button variant="secondary" className="w-[143px] max-[1281px]:w-[137px]" onClick={() => go("02.01")}>
            <CalendarDays />
            Open planner
          </Button>
        </div>
        <Table className="table-fixed">
          <TableHeader>
            <TableRow className="bg-muted max-[1281px]:[&_th]:h-[39px] max-[1281px]:[&_th]:pb-2.5 max-[1281px]:[&_th:first-child]:rounded-l-lg max-[1281px]:[&_th:last-child]:rounded-r-lg [&_th]:text-xs [&_th]:text-muted-foreground">
              <TableHead className="w-[19%] max-[1281px]:w-[180px] min-[1400px]:w-56 pl-5 max-[1281px]:pl-2.5">
                Workspace
              </TableHead>
              <TableHead className="w-[10%] max-[1281px]:w-[84px] min-[1400px]:w-[100px]">Planned</TableHead>
              {days.map((d) => (
                <TableHead
                  className={
                    localDate(d) === localDate(now) ? "text-center text-primary! font-semibold!" : "text-center"
                  }
                  key={localDate(d)}
                >
                  {weekday(d)}
                </TableHead>
              ))}
              <TableHead className="w-[17%] max-[1281px]:w-[94px] min-[1400px]:w-[202px] min-[1400px]:pl-6">
                Weekly goal
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="max-[1281px]:[&_td]:py-[3.5px] max-[1281px]:[&_button]:align-middle">
            {rows.map(({ workspace: c, goals, slots }) => {
              const [overall] = goals
              const gapGoal = goals.find((g) => g.period === "Week" && g.name !== "All posts" && g.remaining > 0)

              const gapLabel =
                gapGoal && gapGoal.remaining === overall.remaining
                  ? gapGoal.name
                  : "post" + (overall.remaining === 1 ? "" : "s")

              const channelGoal = gapGoal ? gapGoal.remaining + " " + gapGoal.name : ""
              const goalLabel = overall.remaining ? overall.remaining + " " + gapLabel : channelGoal

              return (
                <TableRow key={c.id}>
                  <TableCell className="pl-5 max-[1281px]:pl-2">
                    <Button
                      variant="ghost"
                      aria-label={"Open " + c.name}
                      className="w-full justify-start gap-3 min-w-0 max-[1281px]:-ml-0.5 min-[1281px]:ml-px p-0 max-[1281px]:[&>span:first-child]:size-7"
                      onClick={() => {
                        select(c.id)
                        go("01.03")
                      }}
                    >
                      <Face name={c.name} large />
                      <span className="font-semibold truncate">{c.name}</span>
                    </Button>
                  </TableCell>
                  <TableCell className="max-[1281px]:pl-2.5 max-[1281px]:text-[13px] max-[1281px]:[&_b]:font-semibold">
                    <b
                      className={
                        overall.remaining
                          ? "min-[1281px]:text-amber-700 min-[1281px]:dark:text-amber-400"
                          : "font-medium"
                      }
                    >
                      {overall.actual} of {c.goal}
                    </b>
                  </TableCell>
                  {slots.map(({ day: d, date, group, suggested }) => {
                    const p = group.find((post) => post.id === featured?.id) ?? group[0]

                    return (
                      <TableCell
                        key={date}
                        className={
                          "text-center max-[1281px]:p-[3.5px] min-[1281px]:py-[7px] " +
                          (date === localDate(now) ? "min-[1281px]:bg-primary/5" : "")
                        }
                      >
                        {p ? (
                          <PostPopover
                            post={p}
                            initial={p.id === featured?.id}
                            trigger={
                              <Button
                                aria-label={p.title + " / " + p.status}
                                size={p.asset ? "icon-lg" : "sm"}
                                className={
                                  p.asset
                                    ? "min-[1281px]:w-[42px]"
                                    : "h-10 w-16 max-w-full px-1 aria-expanded:ring-2 aria-expanded:ring-primary aria-expanded:ring-offset-1 max-[1281px]:h-9 " +
                                      (p.format === "Article"
                                        ? "bg-[#fbeddb] text-amber-800 aria-expanded:bg-[#fbeddb]"
                                        : "")
                                }
                                variant={p.asset ? "ghost" : "secondary"}
                                title={p.title + " / " + p.status}
                              >
                                <span className="relative flex items-center gap-1">
                                  {p.asset ? (
                                    <span className="h-10 w-[42px] max-[1281px]:size-8">
                                      <Artwork post={p} cover />
                                    </span>
                                  ) : (
                                    <span className="flex flex-col items-start w-[52px] text-[11px] leading-4">
                                      <span className="flex items-center gap-1">
                                        {p.format === "Article" ? (
                                          <BookOpen className="size-3!" />
                                        ) : (
                                          <Type className="size-3!" />
                                        )}
                                        {p.format === "Article" ? "Blog" : p.format}
                                      </span>
                                      <span className="truncate text-xs max-w-full capitalize">
                                        {p.title.split(" ").at(-1)}
                                      </span>
                                    </span>
                                  )}
                                  <span className="absolute -right-1 -bottom-1">
                                    <PostMarker status={p.status} />
                                  </span>
                                </span>
                                {group.length > 1 && "+" + (group.length - 1)}
                              </Button>
                            }
                          />
                        ) : (
                          <Button
                            variant={suggested ? "secondary" : "ghost"}
                            className={
                              suggested
                                ? "min-[1281px]:border-dashed min-[1281px]:border-primary/50 text-primary min-[1281px]:bg-primary/5 max-[1281px]:size-8"
                                : "text-muted-foreground/50"
                            }
                            size="icon-lg"
                            aria-label={"Plan for " + c.name + " on " + weekday(d)}
                            onClick={() => create("Social", date, c.id)}
                          >
                            {suggested ? <Plus /> : "–"}
                          </Button>
                        )}
                      </TableCell>
                    )
                  })}
                  <TableCell className="min-[1400px]:pl-6 text-primary max-[1281px]:text-[13px] max-[1281px]:pr-1">
                    {!goalLabel ? (
                      <span className="inline-flex gap-2 items-center font-medium max-[1281px]:font-semibold text-primary">
                        <Check className="max-[1281px]:hidden" size={16} />
                        Met
                      </span>
                    ) : (
                      <Button
                        variant="ghost"
                        className="max-w-full max-[1281px]:text-primary max-[1281px]:px-0 max-[1281px]:text-[13px]"
                        title={goalLabel}
                        aria-label={"View " + c.name + " commitments / " + goalLabel}
                        onClick={() => {
                          settings("goalWorkspace", c.id)
                          go("01.15")
                        }}
                      >
                        <Plus className="max-[1281px]:hidden" />
                        <span className="truncate">{goalLabel}</span>
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
        <small className="min-[1281px]:hidden block mt-3">
          Cross-posts count once. Drafts count after you send them for review.
        </small>
      </section>
      <div className="flex gap-6 items-center max-[1281px]:hidden">
        {(["Published", "Scheduled", "In review"] as const).map((status) => (
          <small key={status} className="inline-flex gap-2 items-center">
            <PostMarker status={status} />
            {status}
          </small>
        ))}
        <small className="ml-auto">Choose a post to preview it or an empty day to draft.</small>
      </div>
    </>
  )
}
