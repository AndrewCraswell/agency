import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Dialog, DialogContent, DialogTitle, DialogTrigger, DialogDescription } from "@buildkitgg/shadcn/dialog"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@buildkitgg/shadcn/table"
import { ArrowRight, ArrowLeftRight, Lock, Search } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { digest, topics, deliveryMethods, enabled } from "../domain/activity"
import { Choice } from "../ui/Choice"
import { AuditLog } from "./AuditLog"
import { SampleDirectory } from "./SampleDirectory"

export function WorkspaceSettings({
  prefs,
  update
}: {
  prefs: Record<string, string>
  update: (key: string, v: string) => void
}) {
  const { id, data, account, go, workspace, now } = useOrganization()
  const [q, search] = useState("")
  const [workspaceName, choose] = useState(workspace.name)
  const workspaces = data.workspaces.map((c) => c.name)
  const matches = (s: string) => s.toLowerCase().includes(q.toLowerCase())

  if (id === "13.02") {
    const workspaceId = data.workspaces.find((c) => c.name === workspaceName)?.id ?? workspace.id
    const entries = digest(data, workspaceId, now, prefs)

    return (
      <>
        <div className="grid grid-cols-[1fr_1.13fr] gap-6 pt-[11px] mb-16">
          <Label className="grid gap-3">
            Email frequency
            <Choice
              label="Email frequency"
              value={prefs.digest || "Daily digest"}
              options={["Daily digest", "Weekly digest", "Off"]}
              onChange={(value) => update("digest", value)}
            />
          </Label>
          <Label className="grid gap-3">
            Workspace
            <Choice label="Workspace" options={workspaces} value={workspaceName} onChange={choose} />
          </Label>
        </div>
        <Table className="[&_td]:px-3 [&_th]:px-3 [&_th]:text-[13px] [&_th]:text-muted-foreground">
          <TableHeader className="bg-muted/80 h-11">
            <TableRow>
              {["Events", "In app", "Email", "Slack", "Teams"].map((h) => (
                <TableHead key={h} className={h === "Events" ? "w-[39%]" : "w-[15%]"}>
                  {h}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {topics.map((event) => (
              <TableRow key={event}>
                <TableCell className="h-[68px] font-medium">{event}</TableCell>
                {deliveryMethods.map((channel) => {
                  const key =
                    "notify-" +
                    (data.workspaces.find((c) => c.name === workspaceName)?.id ?? workspace.id) +
                    event +
                    channel

                  return (
                    <TableCell key={channel}>
                      <Checkbox
                        aria-label={event + " via " + channel}
                        checked={enabled(prefs, workspaceId, event, channel)}
                        onCheckedChange={(v) => update(key, v ? "yes" : "no")}
                      />
                    </TableCell>
                  )
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <small>Email digests go to the local test inbox.</small>
            <Dialog>
              <DialogTrigger render={<Button variant="link" disabled={prefs.digest === "Off"} />}>
                Preview digest
              </DialogTrigger>
              <DialogContent className="max-h-[80svh] overflow-y-auto">
                <DialogTitle>
                  {workspaceName} / {prefs.digest || "Daily digest"}
                </DialogTitle>
                <DialogDescription>
                  Local preview of the email events you selected. No email will be sent.
                </DialogDescription>
                <div className="divide-y">
                  {entries.map((e) => (
                    <div key={e.id} className="grid gap-1 py-3">
                      <small>{new Date(e.at).toLocaleString()}</small>
                      <p>
                        {e.actor} {e.detail}
                      </p>
                    </div>
                  ))}
                </div>
                {!entries.length && <p>There are no matching events for this period.</p>}
              </DialogContent>
            </Dialog>
          </div>
          <Button className="w-48" variant="outline" onClick={() => go("13.10")}>
            <ArrowLeftRight />
            Edit integrations
          </Button>
        </div>
      </>
    )
  }

  if (id === "13.10") {
    return (
      <>
        <div className="flex items-center justify-between mb-5 -mt-1.5 mr-3">
          <h2>Automation</h2>
          <div className="relative w-70">
            <Input
              type="search"
              aria-label="Find an integration"
              placeholder="Find an integration"
              className="h-10 pr-9 shadow-none"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            <Search size={16} className="absolute top-3 right-3 text-muted-foreground pointer-events-none" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-[22px] gap-y-[17px] mr-3">
          {[
            ["MCP server", "Use your workspace from an AI tool.", "13.11"],
            ["Zapier", "Create drafts from a trigger.", ""],
            ["Make", "Connect a posting scenario.", ""],
            ["n8n", "Use the Outstand node.", ""],
            ["API keys", "Create or revoke access.", ""],
            ["Slack", "Post alerts to a channel.", ""],
            ["Discord", "Share channel notifications.", ""],
            ["Teams", "Send approval reminders.", ""],
            ...(q
              ? [
                  ["Zernio", "Manage social accounts.", "11.01"],
                  ["Firecrawl", "Import a public website.", "12.02"],
                  ["AI writing", "Choose a writing provider.", "13.06"]
                ]
              : [])
          ].map(
            ([title, description, page]) =>
              matches(title) && (
                <Card className="py-4 h-32 shadow-none" key={title}>
                  <CardContent className="gap-3.5 px-4 grid">
                    <h3>{title}</h3>
                    <small>{description}</small>
                    <Button
                      className="justify-between text-primary px-0 h-6 text-[13px]"
                      disabled={!page}
                      variant="ghost"
                      onClick={() => go(page)}
                    >
                      {page ? "Open setup guide" : "Unavailable"}
                      <ArrowRight />
                    </Button>
                  </CardContent>
                </Card>
              )
          )}
        </div>
        <Button
          className="w-[calc(100%-12px)] justify-start h-12 mt-1 text-[13px]"
          variant="secondary"
          onClick={() => go("13.12")}
        >
          <Lock />
          Review integration activity in the audit log
        </Button>
      </>
    )
  }

  if (id === "13.12") {
    return <AuditLog />
  }

  if (account.demo && (id === "13.07" || id === "13.08")) {
    return <SampleDirectory key={id} />
  }

  return null
}
