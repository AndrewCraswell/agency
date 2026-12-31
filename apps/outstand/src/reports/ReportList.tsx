import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@buildkitgg/shadcn/table"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { Files, Plus, CalendarClock, Search } from "lucide-react"
import { useEffect, useEffectEvent, useRef, useState } from "react"
import { useOrganization } from "../context"
import { canManage } from "../domain/identity"
import type { Organization } from "../domain/model"
import { periodStart } from "../domain/reports"
import { reportSetting } from "../domain/reportSettings"
import { reportDelivery } from "../domain/reportSnapshot"
import { EmptyState } from "../ui/EmptyState"
import { Face } from "../ui/Face"
import { dateRange } from "./performance"
import { reportRoute } from "./reportRoute"
import { Schedules } from "./Schedules"

function status(data: Organization, r: Organization["reports"][number]): "Sent" | "Scheduled" | "Draft" {
  if (r.sentAt) {
    return "Sent"
  }

  return r.delivery || data.preferences[reportSetting(r.id, "repeat")] === "on" ? "Scheduled" : "Draft"
}

export function ReportList() {
  const { queries, go, nameOf, account, data, prepareReports } = useOrganization()
  const [tab, choose] = useState("All")

  const labels = {
    All: data.selected ? "All reports" : "All workspaces",
    Draft: "Drafts",
    Scheduled: "Scheduled",
    Sent: "Sent"
  }

  const [q, search] = useState("")
  const searchBox = useRef<HTMLInputElement>(null)
  const [month, pickMonth] = useState("")
  const [issue, setIssue] = useState("")

  const recurring =
    canManage(account.session) &&
    account.session?.role !== "Member" &&
    data.reports.some((r) => data.preferences[reportSetting(r.id, "repeat")] === "on")

  const [checking, setChecking] = useState(recurring)

  function checkDrafts() {
    return prepareReports()
      .then(() => setIssue(""))
      .catch(() => setIssue("Couldn’t check monthly drafts."))
      .finally(() => setChecking(false))
  }

  function retry() {
    setChecking(true)
    setIssue("")
    void checkDrafts()
  }

  const load = useEffectEvent(checkDrafts)

  useEffect(() => {
    if (recurring) {
      void load()
    }
  }, [recurring])

  const periods = [...new Set(queries.reports.map((r) => r.period))].sort(
    (a, b) => periodStart(b).getTime() - periodStart(a).getTime()
  )

  const selected = periods.includes(month) ? month : ""
  const order = new Map(periods.map((period, index) => [period, index]))
  const term = q.trim().toLowerCase()

  const visible = queries.reports
    .filter(
      (r) =>
        (!selected || selected === r.period) &&
        (tab === "All" || status(data, r) === tab) &&
        (!term || [nameOf(r.workspaceId), r.title, r.period].join(" ").toLowerCase().includes(term))
    )
    .sort((a, b) => (order.get(a.period) ?? 0) - (order.get(b.period) ?? 0))

  const filters = !!q || tab !== "All" || !!selected

  return (
    <>
      <div className="flex gap-3 items-start flex-wrap">
        <div className="grow space-y-px">
          <h1>Client reports</h1>
          {periods.length > 1 ? (
            <NativeSelect
              aria-label="Reporting period"
              className="text-muted-foreground [&_select]:h-6 [&_select]:border-transparent [&_select]:shadow-none [&_select]:pl-0"
              value={selected}
              onChange={(e) => pickMonth(e.target.value)}
            >
              <NativeSelectOption value="">All reporting periods</NativeSelectOption>
              {periods.map((period) => (
                <NativeSelectOption key={period}>{period}</NativeSelectOption>
              ))}
            </NativeSelect>
          ) : (
            <p className="text-muted-foreground">{periods[0] ?? "All reporting periods"}</p>
          )}
        </div>
        {canManage(account.session) && <Schedules />}
        <Button className="relative pl-8 sm:w-[176px] mt-1 font-semibold" onClick={() => go("09.08")}>
          <Plus className="absolute left-3" />
          New report
        </Button>
      </div>
      <div className="flex flex-wrap justify-between items-start gap-2 border-b min-h-[54px] max-sm:pb-3">
        <Tabs value={tab} onValueChange={choose}>
          <TabsList
            className="p-0 gap-3 sm:gap-7 h-[52px] pt-4 items-end max-sm:text-xs"
            variant="line"
            aria-label="Report status"
          >
            {Object.entries(labels).map(([value, label]) => (
              <TabsTrigger
                className="sm:min-w-[86px] max-sm:text-xs justify-start px-0 flex-none font-medium data-active:text-primary after:bg-primary"
                key={value}
                value={value}
              >
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="relative max-sm:w-full">
          <Search className="absolute right-3 top-2.5 size-4 pointer-events-none text-muted-foreground" />
          <Input
            ref={searchBox}
            type="search"
            className="w-full sm:w-[225px] xl:w-[246px] pr-10"
            aria-label="Search reports"
            placeholder={data.selected ? "Search reports" : "Search workspaces"}
            value={q}
            onKeyDown={(event) => {
              if (event.key === "Escape" && q) {
                event.preventDefault()
                event.stopPropagation()
                search("")
              }
            }}
            onChange={(e) => search(e.target.value)}
          />
        </div>
      </div>
      <output className="sr-only absolute">{visible.length === 1 ? "1 report" : visible.length + " reports"}</output>
      {visible.length ? (
        <div
          key={tab + selected}
          className="border-b motion-safe:animate-reveal pt-1 [&_[data-slot=table-container]]:max-h-[max(18rem,calc(100svh-424px))] [&_th]:max-xl:px-2 [&_td]:max-xl:px-2 [&_td]:whitespace-normal"
        >
          <Table aria-label="Client reports">
            <TableHeader className="bg-muted sticky top-0 z-10">
              <TableRow>
                {["Workspace", "Delivered", "Period", "Delivery", "Status", ""].map((h) => (
                  <TableHead key={h} className="px-3 h-11 font-medium text-[13px] text-muted-foreground">
                    {h || <span className="sr-only">Actions</span>}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((r) => {
                const label = status(data, r)
                const date = r.sentAt || r.delivery
                const plan = label === "Scheduled" ? "Monthly" : "Manual"
                const counts = reportDelivery(queries, r)

                return (
                  <TableRow key={r.id}>
                    <TableCell className="pl-3 h-[68px] xl:h-[82px] w-[24%]">
                      <div className="flex gap-2.5 items-center">
                        <Face name={nameOf(r.workspaceId)} large />
                        <div id={"report-" + r.id} className="grid gap-1 min-w-0 max-w-[112px] xl:max-w-44">
                          <span className="font-semibold truncate" title={nameOf(r.workspaceId)}>
                            {nameOf(r.workspaceId)}
                          </span>
                          <small className="truncate" title={r.title}>
                            {r.title}
                          </small>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="px-3">
                      {counts ? counts.published + " of " + counts.planned : "Not recorded"}
                    </TableCell>
                    <TableCell className="px-3">{dateRange(r.period)}</TableCell>
                    <TableCell className="px-3">
                      {date
                        ? new Date(date + "T12:00").toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                            year: "numeric"
                          })
                        : plan}
                    </TableCell>
                    <TableCell className="px-3">
                      <Badge
                        className="rounded-md h-6 px-2.5"
                        variant={label === "Scheduled" ? "outline" : "secondary"}
                      >
                        {label}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right pr-5">
                      <Button
                        variant="outline"
                        className="xl:min-w-[136px] font-medium shadow-none"
                        aria-describedby={"report-" + r.id}
                        onClick={() => {
                          go(r.sentAt ? reportRoute(data, r.id) : "09.09", { report: r.id })
                        }}
                      >
                        {!r.sentAt ? "Finish draft" : "View report"}
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      ) : (
        <EmptyState
          icon={Files}
          title={filters ? "No matching reports" : "Create your first report"}
          description={
            filters
              ? "Try a different workspace, month or status."
              : "Summarize a month of results and add your own commentary."
          }
          action={filters ? "Clear filters" : "New report"}
          onClick={() => {
            if (filters) {
              search("")
              choose("All")
              pickMonth("")
              searchBox.current?.focus()
            } else {
              go("09.08")
            }
          }}
        />
      )}
      <div className="rounded-lg xl:mt-12 p-3.5 text-[13px] bg-secondary text-secondary-foreground flex gap-3 items-center">
        <CalendarClock size={16} className="shrink-0" />
        <output className="grow">
          {checking
            ? "Checking monthly drafts…"
            : issue || (
                <>
                  {recurring && "Monthly drafts use the previous month’s results. "}
                  {!recurring && account.demo && "Sample workspace. "}
                  {account.demo ? "Create a test copy to preview delivery." : "Scheduled reports go to the test inbox."}
                </>
              )}
        </output>
        {issue && (
          <Button variant="outline" size="sm" onClick={retry}>
            Try again
          </Button>
        )}
      </div>
    </>
  )
}
