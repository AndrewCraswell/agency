import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@buildkitgg/shadcn/table"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { Files, Plus, CalendarClock, Search } from "lucide-react"
import { useEffect, useEffectEvent, useState } from "react"
import { useOrganization } from "../context"
import { canManage } from "../domain/identity"
import type { Organization } from "../domain/model"
import { reportSetting } from "../domain/reportSettings"
import { reportDelivery } from "../domain/reportSnapshot"
import { EmptyState } from "../ui/EmptyState"
import { Face } from "../ui/Face"
import { dateRange } from "./performance"
import { reportRoute } from "./reportRoute"

function status(data: Organization, r: Organization["reports"][number]): "Sent" | "Planned" | "Draft" {
  if (r.sentAt) {
    return "Sent"
  }

  return r.delivery || data.preferences[reportSetting(r.id, "repeat")] === "on" ? "Planned" : "Draft"
}

export function ReportList() {
  const { queries, go, nameOf, account, data, prepareReports } = useOrganization()
  const [tab, choose] = useState("All")

  const labels = {
    All: data.selected ? "All reports" : "All workspaces",
    Draft: "Drafts",
    Planned: "Planned",
    Sent: "Sent"
  }

  const [q, search] = useState("")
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

  const found = queries.reports.filter((r) =>
    [nameOf(r.workspaceId), r.title, r.period].join(" ").toLowerCase().includes(q.trim().toLowerCase())
  )

  const rows = (filter: string) => found.filter((r) => filter === "All" || status(data, r) === filter)
  const visible = rows(tab)
  const draft = visible.find((r) => !r.sentAt && r.id === queries.report?.id) ?? visible.find((r) => !r.sentAt)
  const period = new Set(visible.map((r) => r.period))
  const filters = !!q || tab !== "All"

  return (
    <>
      <div className="flex gap-3 items-start flex-wrap">
        <div className="grow space-y-1">
          <h1>Client reports</h1>
          <p className="text-muted-foreground">{period.size === 1 ? visible[0].period : "All reporting periods"}</p>
        </div>
        {draft && canManage(account.session) && (
          <Button
            variant="outline"
            className="relative pl-8 w-[204px] mt-1 font-semibold"
            onClick={() => {
              go("09.12", { report: draft.id })
            }}
          >
            <CalendarClock className="absolute left-3" />
            Delivery preferences
          </Button>
        )}
        <Button className="relative pl-8 w-[176px] mt-1 font-semibold" onClick={() => go("09.08")}>
          <Plus className="absolute left-3" />
          New report
        </Button>
      </div>
      <div className="flex flex-wrap justify-between items-start gap-4 border-b min-h-[54px]">
        <Tabs value={tab} onValueChange={choose}>
          <TabsList className="p-0 gap-6 h-[52px] items-end pb-1" variant="line" aria-label="Report status">
            {Object.entries(labels).map(([value, label]) => (
              <TabsTrigger
                className="min-w-20 justify-start px-0 flex-none font-semibold data-active:text-primary after:bg-primary"
                key={value}
                value={value}
              >
                {label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="relative">
          <Search className="absolute right-3 top-2.5 size-4 pointer-events-none text-muted-foreground" />
          <Input
            type="search"
            className="w-[246px] pr-10"
            aria-label="Search reports"
            placeholder={data.selected ? "Search reports" : "Search workspaces"}
            value={q}
            onChange={(e) => search(e.target.value)}
          />
        </div>
      </div>
      {visible.length ? (
        <div
          key={tab}
          className="border-b motion-safe:animate-reveal pt-1 [&_[data-slot=table-container]]:max-h-[max(20rem,calc(100svh-424px))]"
        >
          <Table aria-label="Client reports">
            <TableHeader className="bg-muted sticky top-0 z-10">
              <TableRow>
                {["Workspace", "Delivered", "Period", "Delivery", "Status", ""].map((h) => (
                  <TableHead key={h} className="px-3 h-11 font-normal text-[13px] text-muted-foreground">
                    {h || <span className="sr-only">Actions</span>}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((r) => {
                const label = status(data, r)
                const date = r.sentAt || r.delivery
                const plan = label === "Planned" ? "Monthly" : "Unscheduled"
                const counts = reportDelivery(queries, r)

                return (
                  <TableRow key={r.id}>
                    <TableCell className="pl-3 h-[82px] w-[24%]">
                      <div className="flex gap-2.5 items-center">
                        <Face name={nameOf(r.workspaceId)} large />
                        <div className="grid gap-1 max-w-44">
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
                      <Badge className="rounded-md h-6 px-2.5" variant={r.sentAt ? "secondary" : "outline"}>
                        {label}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right pr-5">
                      <Button
                        variant="outline"
                        className="min-w-[136px] font-semibold"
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
            } else {
              go("09.08")
            }
          }}
        />
      )}
      <div className="rounded-lg p-3.5 text-[13px] bg-secondary text-secondary-foreground flex gap-3 items-center">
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
