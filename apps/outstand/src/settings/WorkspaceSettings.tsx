import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Dialog, DialogContent, DialogTitle, DialogTrigger, DialogDescription } from "@buildkitgg/shadcn/dialog"
import { Label } from "@buildkitgg/shadcn/label"
import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@buildkitgg/shadcn/table"
import { ArrowLeftRight } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { digest, topics, deliveryMethods, enabled } from "../domain/activity"
import { Choice } from "../ui/Choice"
import { AuditLog } from "./AuditLog"
import { Integrations } from "./Integrations"
import { SampleDirectory } from "./SampleDirectory"
import { zones } from "./timeZones"

export function WorkspaceSettings({
  prefs,
  update
}: {
  prefs: Record<string, string>
  update: (key: string, v: string) => void
}) {
  const { id, data, account, go, workspace, now } = useOrganization()
  const [selected, choose] = useState(workspace.id)

  if (id === "13.02") {
    const { id: workspaceId, name: workspaceName } = data.workspaces.find((c) => c.id === selected) ?? workspace

    const local = new Intl.DateTimeFormat("en-US", {
      timeZone: zones.includes(prefs.profileZone) ? prefs.profileZone : zones[0],
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short"
    })

    const entries = digest(data, workspaceId, now, prefs)

    return (
      <>
        <div className="grid sm:grid-cols-[1fr_1.13fr] gap-6 pt-[11px] mb-6 xl:mb-16">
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
            <NativeSelect aria-label="Workspace" value={workspaceId} onChange={(event) => choose(event.target.value)}>
              {data.workspaces.map((client) => (
                <NativeSelectOption key={client.id} value={client.id}>
                  {client.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Label>
        </div>
        <Table
          aria-label="Notification channels"
          className="min-w-[460px] [&_td]:px-3 [&_th]:px-3 [&_th]:text-[13px] [&_th]:text-muted-foreground"
        >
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
                  const key = "notify-" + workspaceId + event + channel

                  return (
                    <TableCell key={channel}>
                      <Checkbox
                        aria-label={event + " via " + channel}
                        disabled={channel === "Email" && prefs.digest === "Off"}
                        checked={
                          channel === "Email" && prefs.digest === "Off"
                            ? false
                            : enabled(prefs, workspaceId, event, channel)
                        }
                        onCheckedChange={(v) => update(key, v ? "yes" : "no")}
                      />
                    </TableCell>
                  )
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <div className="flex flex-wrap gap-3 items-center justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <small>
              {prefs.digest === "Off"
                ? "Email is off. Your event choices stay selected."
                : "Test inbox only. Slack and Teams are previews."}
            </small>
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
                      <small>{local.format(new Date(e.at))}</small>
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
    return <Integrations />
  }

  if (id === "13.12") {
    return <AuditLog />
  }

  if (account.demo && (id === "13.07" || id === "13.08")) {
    return <SampleDirectory key={id} />
  }

  return null
}
