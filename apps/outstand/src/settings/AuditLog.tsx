import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Popover, PopoverTrigger, PopoverContent, PopoverTitle } from "@buildkitgg/shadcn/popover"
import { Table, TableHeader, TableHead, TableRow, TableBody, TableCell } from "@buildkitgg/shadcn/table"
import { Calendar, Download } from "lucide-react"
import { useState } from "react"
import { csv } from "../adapters/csv"
import { useOrganization } from "../context"
import { localDate, plusDays } from "../domain/posts"
import { download } from "../print"
import { Choice } from "../ui/Choice"

type Event = { when: Date; who: string; activity: string; workspaceName: string; type: string }

const headings = ["When", "Who", "Activity", "Workspace"]

function formatWhen(date: Date, now: Date) {
  if (localDate(date) === localDate(now)) {
    return "Today, " + date.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
  }

  if (localDate(date) === localDate(plusDays(now, -1))) {
    return "Yesterday"
  }

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: now.getFullYear() === date.getFullYear() ? undefined : "numeric"
  })
}

function exportActivity(rows: Event[]) {
  const lines = [headings, ...rows.map((r) => [r.when.toISOString(), r.who, r.activity, r.workspaceName])]

  download("activity.csv", csv(lines), "text/csv")
}

export function AuditLog() {
  const { data, now, nameOf } = useOrganization()
  const [workspaceName, choose] = useState("All workspaces")
  const [action, setAction] = useState("All actions")
  const [q, search] = useState("")
  const [limit, show] = useState(7)
  const [start, from] = useState("")
  const [end, until] = useState("")

  const rows: Event[] = (data.audit ?? []).map((entry) => ({
    when: new Date(entry.at),
    who: entry.actor,
    type: entry.action,
    activity: entry.detail.charAt(0).toUpperCase() + entry.detail.slice(1),
    workspaceName: nameOf(entry.workspaceId) || data.name
  }))

  const actions = [...new Set(rows.map((row) => row.type))].sort()

  const matches = rows.filter((row) => {
    const day = localDate(row.when)

    return (
      (!start || day >= start) &&
      (!end || day <= end) &&
      (workspaceName === "All workspaces" || workspaceName === row.workspaceName) &&
      (action === "All actions" || action === row.type) &&
      [row.who, row.activity, row.workspaceName].join(" ").toLowerCase().includes(q.trim().toLowerCase())
    )
  })

  return (
    <>
      <header className="flex flex-wrap items-center gap-4 pt-6 pb-[30px] border-b">
        <h1 className="grow">Audit log</h1>
        <Popover>
          <PopoverTrigger
            render={
              <Button
                className="w-[290px] max-w-full xl:mr-[20.6%] justify-between font-normal shadow-none h-10"
                variant="outline"
              >
                {start || end ? (start || "Beginning") + " – " + (end || "Today") : "All dates"}
                <Calendar />
              </Button>
            }
          />
          <PopoverContent className="p-5 gap-5" align="end">
            <PopoverTitle>Filter by date</PopoverTitle>
            <Label className="grid gap-2">
              From
              <Input type="date" value={start} max={end || localDate(now)} onChange={(e) => from(e.target.value)} />
            </Label>
            <Label className="grid gap-2">
              Through
              <Input type="date" value={end} min={start} max={localDate(now)} onChange={(e) => until(e.target.value)} />
            </Label>
            {start && end && start > end && <p role="alert">Choose an end date on or after the start date.</p>}
            <Button
              variant="outline"
              onClick={() => {
                from("")
                until("")
              }}
            >
              All dates
            </Button>
          </PopoverContent>
        </Popover>
      </header>
      <div className="grid min-[1280px]:grid-cols-[1.25fr_1fr_0.75fr_auto] sm:grid-cols-2 gap-4 mb-[59px] [&_select]:shadow-none">
        <Choice
          label="Workspace"
          value={workspaceName}
          options={["All workspaces", data.name, ...data.workspaces.map((c) => c.name)]}
          onChange={choose}
        />
        <Choice label="Action" value={action} options={["All actions", ...actions]} onChange={setAction} />
        <Input
          type="search"
          className="h-10 text-[13px] shadow-none"
          placeholder="Actor or change"
          aria-label="Filter activity"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
        <Button
          className="relative w-[182px] text-[13px] shadow-none"
          variant="outline"
          disabled={!matches.length}
          onClick={() => exportActivity(matches)}
        >
          <Download className="absolute left-3" />
          Export CSV
        </Button>
      </div>
      <Table
        aria-label="Organization activity"
        className="min-w-[640px] table-fixed [&_td]:whitespace-normal [&_td]:wrap-anywhere [&_td]:px-3 [&_th]:px-3 [&_th]:text-[13px] [&_th]:font-normal [&_th]:text-muted-foreground"
      >
        <TableHeader className="bg-muted/80 h-11">
          <TableRow>
            {headings.map((title, i) => (
              <TableHead key={title} style={{ width: ["17.75%", "17.85%", "41.5%", "22.9%"][i] }}>
                {title}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {matches.slice(0, limit).map((row, i) => (
            <TableRow key={i} className="h-[75px]">
              <TableCell className="font-medium" title={row.when.toLocaleString()}>
                {formatWhen(row.when, now)}
              </TableCell>
              <TableCell>{row.who}</TableCell>
              <TableCell>{row.activity}</TableCell>
              <TableCell>{row.workspaceName}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <output className="sr-only">{matches.length} matching activity records</output>
      {matches.length > limit && (
        <Button variant="ghost" className="mx-auto flex text-primary text-[13px]" onClick={() => show(limit + 7)}>
          Show more activity
        </Button>
      )}
      {!matches.length && (
        <output className="py-6 text-muted-foreground">
          {rows.length ? "No activity matches these filters." : "Changes to this organization will appear here."}
        </output>
      )}
    </>
  )
}
