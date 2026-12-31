import { Alert, AlertDescription } from "@buildkitgg/shadcn/alert"
import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@buildkitgg/shadcn/dropdown-menu"
import { Table, TableHeader, TableHead, TableBody, TableRow, TableCell } from "@buildkitgg/shadcn/table"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { Plus, Link, TriangleAlert, CircleCheck, ChevronLeft } from "lucide-react"
import { useState } from "react"
import { ChannelMark } from "../compose/ChannelMark"
import { useOrganization } from "../context"
import { sites } from "../domain/model"
import { searchMatch } from "../shell/searchMatch"
import { BlogSites } from "./BlogSites"
import { accountActivity, connectionHealth } from "./health"
import { ManagedAccounts } from "./ManagedAccounts"
import { accountType, sampleProgress } from "./request"
import { useConnection } from "./useConnection"

export function Connections() {
  const { account, workspace, highlighted } = useOrganization()

  return account.demo ? (
    <SampleConnections key={workspace.id} />
  ) : (
    <ManagedAccounts key={workspace.id + ":" + highlighted} />
  )
}

function SampleConnections() {
  const { id, data, workspace, go, reveal, requested, highlighted, now } = useOrganization()
  const blog = id.startsWith("05.")
  const [filter, setFilter] = useState("All accounts")
  const { state, connect, busy, error } = useConnection("", { load: !blog })

  const accounts = [...data.accounts, ...state.accounts].filter(
    (a) => a.workspaceId === workspace.id && !sites.includes(a.platform)
  )

  const records = accounts.map((entry) => ({ entry, ...connectionHealth(entry, now) }))

  const disconnected = records.filter((a) => a.expired)

  const activity = accountActivity(
    data.posts,
    accounts,
    disconnected.map(({ entry }) => entry),
    workspace.id
  )

  const open = new Map<string, number>()

  for (const thread of data.conversations) {
    if (thread.workspaceId === workspace.id && thread.state === "Open") {
      const key = thread.accountId ?? thread.channel
      open.set(key, (open.get(key) ?? 0) + 1)
    }
  }

  const issues = records.filter((a) => a.reconnect && !a.pending)
  const waiting = records.filter((a) => a.pending)
  const filtered = filter === "Needs action" ? issues : waiting
  const displayed = filter === "All accounts" ? records : filtered

  const progress = requested === "11.06"

  return (
    <>
      <header
        className={
          blog
            ? "pt-3 pb-2"
            : "flex gap-3 items-center flex-wrap pt-3 max-sm:[&_button]:w-full [&_button]:relative [&_button_svg]:absolute [&_button_svg]:left-3 [&_button]:font-semibold [&_button]:text-[13px]"
        }
      >
        <div className="grow">
          <h1 className={blog ? "text-[29px] leading-9 mb-2" : undefined}>Accounts</h1>
          {blog && <p className="text-muted-foreground">Manage {workspace.name}’s publishing destinations.</p>}
        </div>

        {!blog && !progress && (
          <>
            <Button variant="outline" className="w-[204px]" onClick={() => go("11.05")}>
              <Link />
              Send connect link
            </Button>
            <Button className="w-[224px]" onClick={() => go("11.02")}>
              <Plus />
              Connect an account
            </Button>
          </>
        )}
      </header>
      <Tabs className="border-b" value={id} onValueChange={(page) => go(page)}>
        <TabsList
          aria-label="Publishing destinations"
          variant="line"
          className={
            blog
              ? "gap-[46px] h-[44px] mb-1.5 [&_[data-slot=tabs-trigger]]:pl-0 [&_[data-active]]:text-primary [&_[data-active]]:after:bg-primary"
              : "gap-[46px] px-0 min-h-[44px] mb-2 [&_[data-slot=tabs-trigger]:first-child]:pr-3 [&_[data-slot=tabs-trigger]:first-child]:after:inset-x-0 [&_[data-slot=tabs-trigger]]:px-0 [&_[data-active]]:font-semibold [&_[data-active]]:text-primary [&_[data-active]]:after:bg-primary"
          }
        >
          <TabsTrigger value="11.01">Social accounts</TabsTrigger>
          <TabsTrigger value="05.01">Blog sites</TabsTrigger>
        </TabsList>
      </Tabs>
      {progress && <RequestOverview />}
      {!progress &&
        (blog ? (
          <BlogSites />
        ) : (
          <>
            {disconnected.length > 0 && (
              <Alert className="bg-[#fff2d9] dark:bg-muted text-amber-900 dark:text-foreground border-none min-h-[43px] py-[11px] mt-1.5 [&_[data-slot=alert-description]]:text-[13px]">
                <TriangleAlert />
                <AlertDescription className="text-inherit">
                  {disconnected.map(({ entry }) => entry.platform).join(", ")}{" "}
                  {disconnected.length === 1 ? "is" : "are"} disconnected.{" "}
                  {activity.held
                    ? "Reconnect to review " +
                      activity.held +
                      (activity.held === 1 ? " post on hold." : " posts on hold.")
                    : "Reconnect to resume publishing."}
                </AlertDescription>
              </Alert>
            )}
            <div className="flex justify-between items-center gap-2 flex-wrap border-b min-h-12 max-sm:pb-1 sm:[&_[data-slot=tabs-list]]:h-11">
              <Tabs value={filter} onValueChange={setFilter}>
                <TabsList
                  variant="line"
                  aria-label="Account status"
                  className="px-0 gap-3 max-sm:h-auto max-sm:flex-wrap max-sm:justify-start md:gap-[48px] xl:gap-[70px] [&_button]:flex-none [&_button]:px-0 [&_button]:min-w-24 md:[&_button:not(:last-child)]:w-24 [&_button]:justify-start [&_[data-active]]:font-semibold [&_[data-active]]:text-primary [&_[data-active]]:after:bg-primary"
                >
                  <TabsTrigger value="All accounts">All accounts</TabsTrigger>
                  <TabsTrigger value="Needs action">Needs action ({issues.length})</TabsTrigger>
                  <TabsTrigger value="Waiting">Waiting for client ({waiting.length})</TabsTrigger>
                </TabsList>
              </Tabs>
              <Button
                variant="ghost"
                className="text-muted-foreground text-[13px] max-lg:w-full"
                onClick={() => go("11.06")}
              >
                Connection progress
              </Button>
            </div>
            {error && <p role="alert">{error}</p>}
            {state.options?.map((o) => (
              <Button key={o.id} disabled={busy} variant="outline" onClick={() => connect(o.id)}>
                {o.name || o.id}
              </Button>
            ))}
            <Table
              aria-label="Social accounts"
              className="mt-[6px] table-fixed max-lg:block max-lg:[&_td]:p-0 lg:min-w-[840px] max-[1149px]:[&_td]:px-2 max-[1149px]:[&_th]:px-2 [&_td]:px-3 [&_th]:px-3 xl:[&_td:first-child]:pl-3.5 [&_button]:font-semibold [&_button]:text-[13px]"
            >
              <colgroup className="max-lg:hidden">
                <col className="w-[18%]" />
                <col className="w-[21%]" />
                <col className="w-[18.4%]" />
                <col className="w-[15.2%]" />
                <col className="w-[12.8%]" />
                <col />
              </colgroup>
              <TableHeader className="bg-muted max-lg:sr-only">
                <TableRow>
                  {["Channel", "Account", "Connection", "Inbox", "Posts", "Action"].map((h) => (
                    <TableHead key={h} className="text-muted-foreground font-normal h-11 text-[13px]">
                      <span className={h === "Action" ? "sr-only" : undefined}>{h}</span>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody className="max-lg:block">
                {displayed.map(({ entry, pending, label, reconnect, expired }) => {
                  const { platform } = entry

                  const count = activity.label(entry.id)
                  const conversations = (open.get(entry.id) ?? 0) + (open.get(platform) ?? 0)
                  const attention = expired ? "bg-red-50 text-red-800" : "bg-[#fff2d9] text-amber-800"
                  const tone = pending ? "bg-indigo-50 text-indigo-800" : ""

                  return (
                    <TableRow
                      className="max-lg:grid max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:gap-x-2 max-lg:gap-y-1.5 max-lg:items-center max-lg:p-3"
                      key={entry.id}
                      {...searchMatch(entry.id === highlighted)}
                    >
                      <TableCell className="lg:h-[72px] font-semibold">
                        <span className="flex items-center gap-3 [&_img]:size-5">
                          <ChannelMark channel={platform} decorative />
                          {platform}
                        </span>
                      </TableCell>
                      <TableCell
                        className="truncate max-lg:col-start-1 max-lg:row-start-2 max-lg:text-muted-foreground"
                        title={entry.name}
                      >
                        {entry.name}
                      </TableCell>
                      <TableCell className="max-lg:col-start-2 max-lg:row-start-1 max-lg:text-right">
                        <Badge
                          variant="secondary"
                          className={
                            "h-[25px] rounded-md " + (reconnect ? "px-2.5 " : "") + (reconnect ? attention : tone)
                          }
                        >
                          {label}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-lg:text-xs max-lg:text-muted-foreground">
                        {entry.inbox ?? conversations + " open"}
                      </TableCell>
                      <TableCell className="max-lg:text-xs max-lg:text-right">{count ?? "None"}</TableCell>
                      <TableCell className="max-lg:row-start-2 max-lg:col-start-2">
                        {reconnect || pending ? (
                          <Button
                            className="w-full max-w-[137px] shadow-none"
                            aria-label={
                              (pending ? "Review request for " + platform + ", " : "Reconnect " + platform + " for ") +
                              entry.name
                            }
                            variant={pending ? "outline" : "secondary"}
                            onClick={() => reveal(pending ? "11.05" : "11.02", entry.id)}
                          >
                            {pending ? "Review request" : "Reconnect"}
                          </Button>
                        ) : (
                          <DropdownMenu>
                            <DropdownMenuTrigger
                              render={
                                <Button
                                  className="w-full max-w-[137px] shadow-none"
                                  variant="outline"
                                  aria-label={"Manage " + platform + " for " + entry.name}
                                />
                              }
                            >
                              Manage
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => go("02.01")}>View planner</DropdownMenuItem>
                              <DropdownMenuItem onClick={() => reveal("11.05", entry.id)}>
                                Request access
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
            {!displayed.length && <output>No matching accounts for {workspace.name}.</output>}
          </>
        ))}
    </>
  )
}

function RequestOverview() {
  const { data, workspace, go } = useOrganization()
  const { name, rows, total } = sampleProgress(data, workspace.id)

  return (
    <div className="space-y-10 max-w-[700px]">
      {total > 0 && (
        <Alert className="bg-secondary text-secondary-foreground border-none min-h-[53px] items-center">
          <CircleCheck />
          <AlertDescription className="text-inherit">
            {rows
              .filter((r) => r.connected)
              .map((r) => r.platform)
              .join(", ")}{" "}
            connected in this preview.
          </AlertDescription>
        </Alert>
      )}
      <div className="flex flex-wrap items-center gap-5">
        <h2 className="grow">{name || workspace.name}’s request</h2>
        <Badge variant="secondary">
          {total} of {rows.length} connected
        </Badge>
      </div>
      <Table
        aria-label="Connection progress"
        className="table-fixed max-sm:block max-sm:[&_td]:p-0 sm:[&_td]:px-3 [&_td]:font-medium"
      >
        <colgroup className="max-sm:hidden">
          <col className="w-[30%]" />
          <col className="w-[35%]" />
          <col />
        </colgroup>
        <TableHeader className="bg-muted max-sm:sr-only">
          <TableRow>
            {["Channel", "Account", "Connection"].map((h) => (
              <TableHead key={h} className="px-3 h-11 text-muted-foreground">
                {h}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody className="max-sm:block">
          {rows.map((r) => (
            <TableRow key={r.platform} className="max-sm:grid max-sm:p-3 max-sm:gap-2">
              <TableCell className="sm:h-[87px] px-3">
                <span className="flex gap-3 items-center">
                  <ChannelMark channel={r.platform} decorative />
                  {r.platform}
                </span>
              </TableCell>
              <TableCell className="whitespace-normal wrap-anywhere">
                {r.connected ? r.account || workspace.name : accountType(r.platform)}
              </TableCell>
              <TableCell>
                <Badge
                  variant="secondary"
                  className={
                    "rounded-md min-h-7 min-w-[139px] max-w-full whitespace-normal wrap-anywhere " +
                    (r.connected ? "" : "bg-[#fff2d9] text-amber-900")
                  }
                >
                  {r.connected ? "Connected" : "Waiting for " + (name?.split(" ")[0] || "client")}
                </Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Button variant="outline" onClick={() => go("11.01")}>
        <ChevronLeft />
        Show all accounts
      </Button>
    </div>
  )
}
