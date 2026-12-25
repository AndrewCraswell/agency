import { Button } from "@buildkitgg/shadcn/button"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import {
  Clock,
  Plug,
  MessageSquare,
  MessageCircle,
  History,
  TriangleAlert,
  Inbox,
  ArrowRight,
  ListFilter
} from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { Choice } from "../ui/Choice"
import { Face } from "../ui/Face"
import { WorkspacePicker } from "../ui/WorkspacePicker"
import { focusItems, type AttentionItem } from "./priorities"
import { usePriorities } from "./usePriorities"

export function Attention() {
  const { id, go, nameOf, account } = useOrganization()
  const [filter, setFilter] = useState(id === "01.11" ? "Accounts" : "All")

  const { items: alerts, visit } = usePriorities()
  const [page, setPage] = useState(0)
  const [sort, setSort] = useState("Most urgent first")
  const expanded = id === "01.10" || id === "01.11"
  const workspaces = new Set(alerts.map((a) => a.workspaceId)).size

  const priorities = expanded ? alerts : focusItems(alerts)
  const publishing = priorities.some((a) => a.kind === "Failed" || a.kind === "Missed") ? "Publishing" : "Accounts"

  const categories = expanded
    ? ["All", "Failed", "Accounts", "Approvals", "Inbox"]
    : ["All", publishing, "Approvals", "Feedback"]

  if (expanded && alerts.some((a) => a.overdue)) {
    categories.push("Overdue")
  }

  function matches(a: AttentionItem, kind: string) {
    if (kind === "All") {
      return true
    }

    if (kind === "Overdue") {
      return a.overdue
    }

    if (kind === "Publishing") {
      return ["Accounts", "Failed", "Missed"].includes(a.kind)
    }

    if (kind === "Feedback") {
      return a.kind === "Inbox"
    }

    return a.kind === kind
  }

  const active = categories.includes(filter) ? filter : "All"
  const items = priorities.filter((a) => matches(a, active))

  if (sort === "Client name") {
    items.sort((a, b) => nameOf(a.workspaceId).localeCompare(nameOf(b.workspaceId)))
  }

  const count = expanded ? 9 : 3
  const current = page * count < items.length ? page : 0
  const start = current * count

  const columns = expanded
    ? "grid grid-cols-[minmax(0,2.34fr)_minmax(0,1fr)_minmax(0,1.01fr)_10rem] gap-3 items-center pl-[5px] pr-1 [&_b]:font-medium "
    : "grid grid-cols-[minmax(0,2.04fr)_minmax(0,1fr)_minmax(9rem,0.54fr)_auto] gap-3 items-center px-3 min-[1281px]:pr-4 max-[1281px]:px-0 max-[1281px]:grid-cols-[minmax(0,1fr)_166px_78px_150px] "

  const icons = new Map([
    ["Failed", { Icon: TriangleAlert, color: "bg-red-50 text-red-700" }],
    ["Missed", { Icon: Clock, color: "bg-red-50 text-red-700" }],
    [
      "Inbox",
      expanded
        ? { Icon: Inbox, color: "bg-secondary text-secondary-foreground" }
        : { Icon: MessageCircle, color: "bg-indigo-50 text-indigo-700" }
    ],
    ["Accounts", { Icon: Plug, color: expanded ? "bg-[#fff2d9] text-amber-800" : "bg-red-50 text-red-700" }],
    [
      "Approvals",
      expanded
        ? { Icon: MessageSquare, color: "bg-indigo-50 text-indigo-700" }
        : { Icon: Clock, color: "bg-[#fff2d9] text-amber-800" }
    ]
  ])

  return (
    <section
      className={
        expanded
          ? "space-y-[33px] pt-3 [&_button]:text-[13px] [&_button]:shadow-none"
          : "space-y-2.5 min-[1281px]:-mt-1 min-[1281px]:space-y-[7px] min-[1281px]:[&_button]:text-[13px] min-[1281px]:[&_button]:shadow-none max-[1281px]:ml-[9px] max-[1281px]:mr-[11px] max-[1281px]:pt-[3px] max-[1281px]:[&_button]:shadow-none"
      }
    >
      <div className="flex items-center gap-x-[13px] gap-y-[14.5px] flex-wrap [&_button]:font-semibold">
        {expanded ? (
          <>
            <div className="grow">
              <h1 className="font-bold text-[29px] leading-10">Needs attention</h1>
              <p className="mt-1 text-muted-foreground">
                {alerts.length} {alerts.length === 1 ? "item" : "items"} across {workspaces}{" "}
                {workspaces === 1 ? "workspace" : "workspaces"}
              </p>
            </div>
            <div className="self-start [&_select]:w-[213px] [&_select]:h-10">
              {account.session?.role !== "Member" && <WorkspacePicker all />}
            </div>
            <div className="self-start [&_select]:w-[225px] [&_select]:h-10">
              <Choice
                label="Sort issues"
                options={["Most urgent first", "Client name"]}
                value={sort}
                onChange={(value) => {
                  setSort(value)
                  setPage(0)
                }}
              />
            </div>
            <div className="basis-full" />
          </>
        ) : (
          <h2 className="font-bold min-[1281px]:min-w-[177px] text-[17px] max-[1281px]:min-w-[167px] max-[1281px]:pt-1">
            Needs attention
          </h2>
        )}
        <Tabs
          value={active}
          onValueChange={(value) => {
            setFilter(value)
            setPage(0)
          }}
        >
          <TabsList
            aria-label="Filter priorities"
            className={
              expanded
                ? "w-[min(65vw,776px)] bg-[#edf2f0] dark:bg-muted [&_button]:text-[13px] [&_button]:font-medium"
                : "w-[min(38vw,524px)] bg-[#edf2f0] dark:bg-muted max-[1281px]:w-[459px] max-[1281px]:[&_button:not([data-active])]:font-medium max-[1281px]:[&_button]:text-[13px]"
            }
          >
            {categories.map((k) => (
              <TabsTrigger key={k} value={k}>
                {k} {priorities.filter((a) => matches(a, k)).length}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="grow" />
        {!expanded && (
          <Button
            variant="outline"
            className="max-[1281px]:w-[132px] max-[1281px]:relative max-[1281px]:pl-7 max-[1281px]:[&_svg]:absolute max-[1281px]:[&_svg]:left-3 min-[1281px]:w-32 min-[1281px]:text-primary min-[1281px]:gap-7 min-[1281px]:border-transparent min-[1281px]:shadow-none"
            onClick={() => go("01.10")}
          >
            <ListFilter className="max-[1281px]:hidden" />
            <ArrowRight className="min-[1281px]:hidden" />
            View all
          </Button>
        )}
        <Button
          className={
            expanded ? "w-[169px] relative pl-7 [&_svg]:absolute [&_svg]:left-3" : "max-[1281px]:hidden w-[162px] gap-5"
          }
          variant="outline"
          onClick={() => go("01.12")}
        >
          <History />
          Recent activity
        </Button>
      </div>
      <div
        className={expanded ? "rounded-xl divide-y" : "min-[1281px]:rounded-xl min-[1281px]:border border-y divide-y"}
      >
        {expanded && (
          <div
            className={
              columns +
              "py-[15px] bg-muted rounded-lg [&_small]:text-[13px] [&_small]:leading-[18px] [&_small]:font-medium"
            }
          >
            <small className="pl-[54px]">Issue</small>
            <small>Workspace</small>
            <small>Timing</small>
          </div>
        )}
        {items.slice(start, start + count).map((a) => {
          const { Icon, color } = icons.get(a.kind) ?? { Icon: MessageCircle, color: "bg-indigo-50 text-indigo-700" }

          return (
            <div key={a.id} className={columns + (expanded ? "pt-[14px] pb-4" : "py-[6.5px] min-[1281px]:py-[11px]")}>
              <div className={expanded ? "flex min-w-0 items-center gap-5" : "flex min-w-0 items-center gap-3"}>
                <span
                  className={
                    "shrink-0 p-1 min-[1281px]:p-2 rounded-lg " +
                    (expanded ? "" : "max-[1281px]:bg-transparent max-[1281px]:[&_svg]:size-4 max-[1281px]:m-0.5 ") +
                    color
                  }
                >
                  <Icon size={expanded ? 18 : 20} />
                </span>
                <b
                  title={a.title}
                  className={
                    "truncate " +
                    (expanded ? "font-semibold text-[14px]" : "font-semibold text-[15px] max-[1281px]:text-[14px]")
                  }
                >
                  {a.title}
                </b>
              </div>
              <div
                className={
                  "flex min-w-0 gap-3 items-center font-semibold text-sm max-[1281px]:gap-3 " +
                  (expanded ? "[&>span:first-child]:size-[26px]" : "")
                }
              >
                <Face name={nameOf(a.workspaceId)} />
                <span className="truncate" title={nameOf(a.workspaceId)}>
                  {nameOf(a.workspaceId)}
                </span>
              </div>
              <small
                title={a.time}
                className={
                  "max-[1281px]:leading-tight max-[1281px]:text-right max-[1281px]:text-[11px] wrap-anywhere " +
                  (a.overdue || a.kind === "Failed" ? "text-destructive" : "")
                }
              >
                {a.shortTime && !expanded ? (
                  <>
                    <span className="max-[1281px]:sr-only">{a.time}</span>
                    <span className="min-[1281px]:hidden text-amber-700 dark:text-amber-300" aria-hidden>
                      {a.shortTime}
                    </span>
                  </>
                ) : (
                  a.time
                )}
              </small>
              <Button
                size={expanded ? "default" : "sm"}
                variant={expanded && a.kind === "Failed" ? "secondary" : "outline"}
                className={
                  expanded
                    ? "w-40 h-[34px]"
                    : "w-[158px] max-[1281px]:w-[150px] max-[1281px]:font-semibold max-[1281px]:text-[13px]"
                }
                aria-label={a.action + " / " + a.title + " / " + nameOf(a.workspaceId)}
                onClick={() => visit(a)}
              >
                {a.action}
              </Button>
            </div>
          )
        })}
        {!items.length && (
          <output className="block p-4 text-muted-foreground">
            {alerts.length ? "No items match this filter." : "You’re up to date."}
          </output>
        )}
      </div>
      {expanded && items.length > count && (
        <div className="flex gap-3 items-center -mt-[18px]">
          <small className="grow">
            {start + 1}–{Math.min(start + count, items.length)} of {items.length} items
          </small>
          {start > 0 && (
            <Button variant="outline" onClick={() => setPage(current - 1)}>
              Previous items
            </Button>
          )}
          {start + count < items.length && (
            <Button variant="outline" className="w-40" onClick={() => setPage(current + 1)}>
              <ArrowRight />
              Next {Math.min(count, items.length - start - count)} items
            </Button>
          )}
        </div>
      )}
      {expanded && filter !== "All" && (
        <div className="grid gap-[39px] justify-items-start">
          {filter === "Accounts" && items.some((a) => a.account) && (
            <p className="bg-[#fff2d9] text-amber-800 dark:bg-amber-950 dark:text-amber-100 px-4 h-[46px] rounded-lg w-full flex items-center gap-3 text-[13px]">
              <Plug size={16} /> Reconnect the account before rescheduling affected posts.
            </p>
          )}
          <Button
            className="w-[158px] relative [&_svg]:absolute [&_svg]:left-3"
            variant="outline"
            onClick={() => {
              setFilter("All")
              setPage(0)
            }}
          >
            <ListFilter /> Show all {alerts.length}
          </Button>
        </div>
      )}
    </section>
  )
}
