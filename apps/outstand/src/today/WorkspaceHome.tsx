import { Alert, AlertTitle, AlertAction } from "@buildkitgg/shadcn/alert"
import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent, CardHeader, CardTitle } from "@buildkitgg/shadcn/card"
import {
  CalendarDays,
  Plus,
  TriangleAlert,
  ArrowUpRight,
  ArrowRight,
  Inbox,
  CircleCheck,
  Ellipsis,
  MessageSquare,
  History
} from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { weekday } from "../domain/dates"
import { postingGoals } from "../domain/goals"
import { localDate } from "../domain/posts"
import { totals } from "../domain/reports"
import { canOpen } from "../organization/access"
import { Channels } from "../planner/Channels"
import { Artwork } from "../ui/Artwork"
import { EmptyState } from "../ui/EmptyState"
import { Face } from "../ui/Face"
import { Status } from "../ui/Status"
import { When } from "../ui/When"
import { useActivity } from "./useActivity"
import { usePriorities } from "./usePriorities"

const activityIcons = new Map([
  ["Comments", MessageSquare],
  ["Inbox", Inbox],
  ["Approvals", CircleCheck],
  ["Publishing", CalendarDays]
])

export function WorkspaceHome({ days }: { days: Date[] }) {
  const { now, workspace, select, queries, go, open, create, edit, account } = useOrganization()
  const posts = queries.posts.filter((p) => p.workspaceId === workspace.id)
  const { items, visit: resolve } = usePriorities(workspace.id)
  const alert = items.find((item) => item.account) ?? items[0]
  const [goal] = postingGoals(workspace, posts, days[0])
  const week = days.map((day) => posts.find((p) => p.date.startsWith(localDate(day))))
  const gap = days.findIndex((day, i) => !week[i] && day >= now)

  const coming = posts
    .filter((p) => p.status !== "Published" && (!p.date || p.date >= localDate(now)))
    .sort((a, b) => (a.date || "z").localeCompare(b.date || "z"))

  const previous = new Set(
    posts
      .filter(
        (p) =>
          p.date &&
          Date.parse(p.date) >= now.getTime() - 60 * 86400000 &&
          Date.parse(p.date) < now.getTime() - 30 * 86400000
      )
      .map((p) => p.id)
  )

  const prior = totals(queries.results(workspace.id).filter((m) => previous.has(m.post)))

  const recent = new Set(
    posts
      .filter(
        (p) => p.date && Date.parse(p.date) >= now.getTime() - 30 * 86400000 && Date.parse(p.date) <= now.getTime()
      )
      .map((p) => p.id)
  )

  const metrics = queries.results(workspace.id).filter((m) => recent.has(m.post))
  const results = totals(metrics)

  const activity = useActivity()
    .filter((e) => e.workspaceId === workspace.id)
    .slice(0, 2)

  const [expanded, expand] = useState(false)

  function visit(page: string) {
    select(workspace.id)
    go(page)
  }

  return (
    <div className="space-y-6 pt-3">
      <header className="flex gap-3 items-center pt-0.5 pb-1 [&>span:first-child]:size-[41px] [&>span:first-child_svg]:size-[21px] [&_button]:text-[13px] [&_button]:relative [&_button_svg]:absolute [&_button_svg]:left-3 [&_button]:pl-7">
        <Face name={workspace.name} large />
        <h1 className="grow">{workspace.name}</h1>
        <Button variant="outline" className="w-[162px]" onClick={() => visit("02.01")}>
          <CalendarDays />
          View planner
        </Button>
        <Button className="w-[148px]" onClick={() => open("format")}>
          <Plus />
          New post
        </Button>
      </header>
      {alert && canOpen(alert.destination, account.session) && (
        <Alert className="bg-amber-100/80 text-amber-900 border-0 dark:bg-amber-950 dark:text-amber-100 h-[46px] py-0 items-center">
          <TriangleAlert />
          <AlertTitle title={alert.title} className="row-span-2 truncate pr-40 text-[13px]">
            {alert.title}
            {/[.!?…]$/.test(alert.title) ? "" : "."} {alert.time}
          </AlertTitle>
          <AlertAction className="top-1/2 -translate-y-1/2">
            <Button size="sm" className="gap-8" variant="ghost" onClick={() => resolve(alert)}>
              {alert.action}
              <ArrowRight />
            </Button>
          </AlertAction>
        </Alert>
      )}
      <Card className="py-5 gap-5 min-h-[285px]">
        <CardHeader className="px-[22px]">
          <div className="flex gap-4 items-center">
            <CardTitle className="text-xl font-semibold">This week</CardTitle>
            <Badge variant="secondary" className="w-[113px] h-[25px] rounded-md">
              {goal.actual} of {workspace.goal} planned
            </Badge>
            {gap >= 0 && (
              <span className="text-primary ml-auto font-medium">
                Next gap on {days[gap].toLocaleDateString("en-US", { weekday: "long" })}
              </span>
            )}
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-7 gap-3 px-[22px]">
          {days.map((d, i) => {
            const date = localDate(d)
            const post = week[i]

            return (
              <div className="grid min-w-0 gap-3 content-start" key={date}>
                <small className={date === localDate(now) ? "font-semibold text-primary" : "font-semibold"}>
                  {weekday(d)}
                </small>
                <Button
                  variant={post ? "ghost" : "outline"}
                  className={
                    "w-full p-0 h-[108px] overflow-hidden " +
                    (post ? "" : "border-dashed " + (i === gap ? "bg-primary/10 text-primary" : "bg-muted"))
                  }
                  onClick={() => (post ? edit(post, "02.09") : create("Social", date, workspace.id))}
                  aria-label={(post?.title || "Plan a post") + " on " + weekday(d)}
                >
                  {post ? <Artwork post={post} cover /> : <Plus />}
                </Button>
                {post ? (
                  <div className="min-w-0">
                    <h3 className="truncate text-sm">{post.title}</h3>
                    <small>{post.status}</small>
                  </div>
                ) : (
                  i === gap && <strong className="text-primary">Plan a post</strong>
                )}
              </div>
            )
          })}
        </CardContent>
      </Card>
      <div
        className={
          canOpen("09.01", account.session) ? "grid grid-cols-[minmax(0,1.3fr)_minmax(17rem,1fr)] gap-10" : "grid"
        }
      >
        <section className="space-y-5">
          <div className="flex items-center justify-between">
            <h2>Coming up</h2>
            <Button
              variant="outline"
              className="w-[110px] text-[13px] gap-4"
              aria-expanded={expanded}
              onClick={() => expand(!expanded)}
            >
              <ArrowRight
                className={expanded ? "motion-safe:transition-transform rotate-90" : "motion-safe:transition-transform"}
              />{" "}
              {expanded ? "Show less" : "See all"}
            </Button>
          </div>
          <fieldset aria-label="Workspace posts" className="grid min-w-0 divide-y border-t">
            {(expanded ? coming : coming.slice(0, 4)).map((p, index) => (
              <Button
                key={p.id}
                variant="ghost"
                data-motion={index >= 4 ? "reveal" : undefined}
                className={
                  "w-full px-0 justify-start gap-3 motion-safe:transition-[height,background-color] " +
                  (expanded ? "h-[54px]" : "h-[79px]")
                }
                onClick={() => edit(p, "02.09")}
              >
                <span className={expanded ? "size-10 shrink-0" : "size-12 shrink-0"}>
                  <Artwork post={p} cover />
                </span>
                <span className="grid gap-0.5 min-w-0 grow text-left">
                  <span className="truncate">{p.title}</span>
                  <span className="text-muted-foreground text-xs truncate">
                    <When post={p} />
                  </span>
                </span>
                <span className="flex w-[136px] max-[1100px]:w-auto">
                  <Channels names={p.channels} limit={4} />
                </span>
                <span className="min-w-28 max-[1100px]:min-w-20 text-left [&_[data-slot=badge]]:rounded-md">
                  <Status post={p} />
                </span>
                <Ellipsis className="mr-4 text-muted-foreground" />
              </Button>
            ))}
            {!coming.length && (
              <EmptyState
                icon={CalendarDays}
                title="No upcoming posts"
                description="Start with a caption, an image or an article."
                action="Create a post"
                onClick={() => open("format")}
              />
            )}
          </fieldset>
        </section>
        {canOpen("09.01", account.session) && (
          <aside className="space-y-7 pt-1.5">
            <Card className="min-h-[184px] gap-5 py-3 [&_[data-slot=card-header]]:px-5 [&_[data-slot=card-content]]:px-5">
              <CardHeader>
                <div className="flex justify-between items-center">
                  <CardTitle className="font-semibold">Last 30 days</CardTitle>
                  <Button size="icon-sm" aria-label="View analytics" variant="ghost" onClick={() => visit("09.01")}>
                    <ArrowUpRight />
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {metrics.length ? (
                  <div className="grid grid-cols-3 gap-4">
                    {(["reach", "clicks", "followers"] as const).map((k) => (
                      <div key={k}>
                        <small className="capitalize">{k === "clicks" ? "Link clicks" : k}</small>
                        <h2 className="mt-1 text-2xl font-semibold">
                          {k === "reach"
                            ? results[k].toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 1 })
                            : results[k].toLocaleString()}
                        </h2>
                        {prior[k] > 0 && (
                          <small
                            className={
                              "block font-medium mt-2 " + (results[k] >= prior[k] ? "text-primary" : "text-amber-700")
                            }
                            title="Change from the previous 30 days"
                          >
                            {(results[k] - prior[k]).toLocaleString("en-US", { signDisplay: "exceptZero" })}
                          </small>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p>No measurements yet.</p>
                )}
              </CardContent>
            </Card>
            <section className="grid gap-3 min-w-0">
              <h2>Recent activity</h2>
              {activity.map((event) => {
                const Icon = activityIcons.get(event.type) ?? History

                return (
                  <Button
                    key={event.id}
                    className="justify-start gap-4 h-14 px-0 w-full min-w-0"
                    variant="ghost"
                    onClick={event.visit}
                  >
                    <span className="size-[38px] bg-secondary text-primary rounded-lg inline-grid place-items-center shrink-0">
                      <Icon />
                    </span>
                    <span className="grid text-left gap-1 min-w-0">
                      <span className="truncate" title={event.title}>
                        {event.title}
                      </span>
                      <small>
                        {event.time.toLocaleString("en-US", {
                          month: "short",
                          day: "numeric",
                          hour: "numeric",
                          minute: "2-digit"
                        })}
                      </small>
                    </span>
                  </Button>
                )
              })}
              {!activity.length && <p className="text-muted-foreground">No recent activity.</p>}
            </section>
          </aside>
        )}
      </div>
    </div>
  )
}
