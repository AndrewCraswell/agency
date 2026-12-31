import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent, CardHeader, CardTitle } from "@buildkitgg/shadcn/card"
import { Progress } from "@buildkitgg/shadcn/progress"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import {
  Video,
  CalendarDays,
  Settings2,
  ChevronRight,
  Plus,
  Check,
  ListChecks,
  TriangleAlert,
  Calendar,
  Newspaper,
  CalendarCheck,
  Send,
  FileText
} from "lucide-react"
import { useState } from "react"
import { ChannelMark } from "../compose/ChannelMark"
import { useOrganization } from "../context"
import { postingGoals } from "../domain/goals"
import { canManage } from "../domain/identity"
import { plusDays } from "../domain/posts"
import { Choice } from "../ui/Choice"
import { Face } from "../ui/Face"
import { goalPost } from "./goalPost"
import { WeeklyCommitments } from "./WeeklyCommitments"

const icons = new Map([
  ["Reel", <Video key="Reel" size={19} />],
  ["Instagram", <ChannelMark key="Instagram" channel="Instagram" decorative />],
  ["LinkedIn", <ChannelMark key="LinkedIn" channel="LinkedIn" decorative />],
  ["Blog article", <Newspaper key="Blog article" size={19} />],
  ["All posts", <Calendar key="All posts" size={19} />],
  ["Text", <FileText key="Text" size={19} />]
])

const columns = "grid grid-cols-[22%_13%_13%_1fr_10%_9rem] items-center"

export function Commitments({ start }: { start: Date }) {
  const { workspaces, workspace, data, posts, go, settings, id, edit, account } = useOrganization()
  const [filter, setFilter] = useState("All targets")
  const [expanded, expand] = useState("")
  const [channel, setChannel] = useState("All channels and formats")

  const weekRange = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" }).formatRange(
    start,
    plusDays(start, 6)
  )

  const detail = id === "01.15"
  const list = detail ? [workspaces.find((c) => c.id === data.preferences.goalWorkspace) ?? workspace] : workspaces
  const options = [...new Set(workspaces.flatMap((c) => c.commitments?.map((g) => g.name) ?? []))]

  return (
    <>
      {!detail && (
        <>
          <div className="flex gap-3 items-start pt-3">
            <div className="grow">
              <h1 className="font-bold">Posting targets</h1>
              <p className="mt-1.5 text-muted-foreground">{weekRange}</p>
            </div>
            {canManage(account.session) && (
              <Button
                variant="outline"
                className="mt-0.5 w-[156px] relative text-[13px] [&_svg]:absolute [&_svg]:left-3 pl-7"
                onClick={() => go("01.02")}
              >
                <Settings2 />
                Edit targets
              </Button>
            )}
            <Button
              className="mt-0.5 w-[236px] relative text-[13px] [&_svg]:absolute [&_svg]:left-3"
              onClick={() => go("01.09")}
            >
              <CalendarDays />
              Plan missing content
            </Button>
          </div>
          <div className="flex gap-3 py-2.5 items-center [&_select]:w-[272px] [&_select]:h-10">
            <Tabs value={filter} onValueChange={setFilter}>
              <TabsList className="w-[331px] bg-[#edf2f0] [&_button]:text-[13px]">
                <TabsTrigger value="All targets">All workspaces</TabsTrigger>
                <TabsTrigger value="Needs attention">Needs attention</TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="grow" />

            <Choice
              label="Channel or format"
              options={["All channels and formats", ...options]}
              value={channel}
              onChange={setChannel}
            />
          </div>
        </>
      )}
      {list.map((c) => {
        const goals = postingGoals(c, posts, start)

        if (detail) {
          return <WeeklyCommitments key={c.id} workspace={c} goals={goals} range={weekRange} />
        }

        const visible = goals.filter(
          (g) =>
            (g !== goals[0] || goals.length === 1 || g.remaining > 0) &&
            (channel === "All channels and formats" || channel === g.name) &&
            (filter === "All targets" || g.remaining)
        )

        if (!visible.length) {
          return null
        }

        const unmet = goals.filter((g) => g.remaining)
        const missing = unmet.length

        const active =
          (expanded || list[0]?.id) === c.id || channel !== "All channels and formats" || filter !== "All targets"

        if (!active) {
          return (
            <Button
              key={c.id}
              variant="outline"
              className="grid grid-cols-[auto_1.57fr_0.93fr_1.65fr_1.3fr_auto] gap-4 h-[66px] -mt-1 w-full px-5 text-left rounded-xl shadow-none [&_small]:text-sm [&_b]:font-medium [&_[data-slot=badge]]:rounded-md"
              onClick={() => expand(c.id)}
            >
              <Face name={c.name} large />
              <b>{c.name}</b>
              <small>
                {goals[0].actual} of {c.goal} planned
              </small>
              <Progress
                aria-label={c.name + " planned posts"}
                className="w-[78%] h-[7px] [&_[data-slot=progress-track]]:h-[7px]"
                value={Math.min(100, (100 * goals[0].actual) / (c.goal || 1))}
              />
              <Badge
                variant="secondary"
                className={missing ? "w-34 h-6 justify-start bg-amber-100/75 text-amber-800" : "w-34 h-6 justify-start"}
              >
                {missing ? <CalendarCheck /> : <Check />}
                {missing ? missing + (missing === 1 ? " gap" : " gaps") : "All goals met"}
              </Badge>
              <ChevronRight />
            </Button>
          )
        }

        return (
          <Card key={c.id} className="py-0 gap-0 mb-[25px] mt-px">
            <CardHeader className="px-5 [&_[data-slot=badge]]:rounded-md [&_button]:text-[13px] [&_button]:shadow-none">
              <div className="grid grid-cols-[auto_1.36fr_0.8fr_2.04fr_9.5rem] gap-3 items-center h-21 [&>span:first-child]:size-[39px] [&>span:first-child_svg]:size-5">
                <Face name={c.name} large />
                <div className="grow">
                  <CardTitle className="text-lg font-semibold">{c.name}</CardTitle>
                  <small>
                    {goals[0].actual} of {c.goal} posts planned this week
                  </small>
                </div>
                <Badge
                  variant="secondary"
                  className={
                    missing ? "bg-amber-100/75 text-amber-800 w-full justify-start h-6" : "w-full h-6 justify-start"
                  }
                >
                  {missing ? <TriangleAlert /> : <Check />}
                  {missing ? missing + (missing === 1 ? " unmet target" : " unmet targets") : "All targets met"}
                </Badge>
                <div className="grid gap-1 pl-2">
                  {unmet.slice(0, 2).map((g) => (
                    <span className="text-xs font-medium text-amber-800 dark:text-amber-300" key={g.name + g.period}>
                      {g.remaining} {g.name === "All posts" ? "" : g.name}{" "}
                      {g.name !== "Blog article" && (g.remaining === 1 ? "post" : "posts")} by {g.deadline}
                    </span>
                  ))}
                </div>

                <Button
                  variant="outline"
                  className="relative pl-7 [&_svg]:absolute [&_svg]:left-3"
                  onClick={() => {
                    settings("goalWorkspace", c.id)
                    go("01.15")
                  }}
                >
                  <ListChecks />
                  See details
                </Button>
              </div>
            </CardHeader>
            <CardContent className="divide-y border-t gap-0 [&_[data-slot=progress]]:h-[7px] [&_[data-slot=badge]]:rounded-md [&_button]:text-[13px] [&_button]:shadow-none">
              <div className={columns + " h-[46px]"}>
                <small>Commitment</small>
                <small>Period</small>
                <small>Planned</small>
                <small>Progress</small>
                <small>Still needed</small>
              </div>
              {visible.map((g) => (
                <div key={g.name + g.period} className={columns + " min-h-[61px]"}>
                  <b className="flex items-center gap-5 font-medium">
                    <GoalIcon name={g.name} />
                    {["Blog article", "Reel"].includes(g.name) ? g.name + "s" : g.name}
                  </b>
                  <small>{g.dates}</small>
                  <span>
                    {g.actual} of {g.count}
                  </span>
                  <Progress
                    aria-label={c.name + " / " + g.name + " / " + g.period}
                    className={
                      "w-[72%] bg-border " + (g.remaining ? "[&_[data-slot=progress-indicator]]:bg-amber-600" : "")
                    }
                    value={Math.min(100, (100 * g.actual) / (g.count || 1))}
                  />
                  <span className={g.remaining ? "text-amber-700" : "text-primary"}>
                    {g.remaining ? (
                      g.remaining + (g.remaining === 1 ? " post" : " posts")
                    ) : (
                      <Badge variant="secondary" className="h-6 w-19">
                        <Check />
                        Met
                      </Badge>
                    )}
                  </span>
                  {g.remaining > 0 && (
                    <Button variant="secondary" onClick={() => edit(goalPost(c.id, g.name))}>
                      <Plus />
                      {g.name === "Blog article" ? "Plan article" : "Plan a post"}
                    </Button>
                  )}
                </div>
              ))}
              <p className="py-2 text-xs text-muted-foreground">
                A cross-post counts once in the weekly total and once for each channel. Articles have a separate monthly
                goal.
              </p>
            </CardContent>
          </Card>
        )
      })}
    </>
  )
}

function GoalIcon({ name }: { name: string }) {
  return (
    <span className="text-primary" aria-hidden="true">
      {icons.get(name) ?? <Send size={19} />}
    </span>
  )
}
