import { Button } from "@buildkitgg/shadcn/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@buildkitgg/shadcn/table"
import { ExternalLink } from "lucide-react"
import { useOrganization } from "../context"
import type { Post } from "../domain/model"
import { byChannel } from "../domain/reports"
import { percent } from "../domain/reportSnapshot"
import { Channels } from "../planner/Channels"
import { boostedReach, impressions, sourceReach, type Results, type Traffic } from "./performance"

type PostChannelsProps = { post: Post; rows: Results; traffic: Traffic }

export function PostChannels({ post, rows, traffic }: PostChannelsProps) {
  const { edit, settings } = useOrganization()
  const channels = byChannel(rows)
  const top = channels[0]?.reach || 1
  const all = traffic === "All"
  const split = boostedReach(rows) !== undefined

  return (
    <Table>
      <TableHeader className="bg-muted [&_th]:h-11 [&_th]:text-[13px] [&_th]:text-muted-foreground [&_th]:px-3">
        <TableRow>
          {[
            "Channel",
            split ? "Organic and boosted" : "Relative reach",
            "Reach",
            "Impressions",
            "Engagements",
            "Rate",
            "Clicks"
          ].map((h) => (
            <TableHead key={h}>{h}</TableHead>
          ))}
          <TableHead>
            <span className="sr-only">Post</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody className="[&_td]:h-16 [&_td]:px-3 border-b">
        {channels.map((c) => {
          const channelRows = rows.filter((r) => r.channel === c.channel)
          const reach = sourceReach(channelRows, traffic)
          const paid = boostedReach(channelRows) ?? 0

          return (
            <TableRow key={c.channel}>
              <TableCell className="w-[16.5%]">
                <span className="flex gap-3 items-center font-semibold">
                  <Channels names={[c.channel]} />
                  {c.channel}
                </span>
              </TableCell>
              <TableCell className="w-1/5">
                <div
                  className="flex h-3.5 rounded overflow-hidden divide-x divide-background"
                  style={{ width: (100 * (reach ?? 0)) / top + "%" }}
                >
                  <span className="sr-only">
                    {split ? c.reach - paid + " organic, " + paid + " boosted" : "Reach " + c.reach}
                  </span>
                  {traffic !== "Boosted" && <span className="bg-primary" style={{ flex: c.reach - paid }} />}
                  {traffic !== "Organic" && paid > 0 && <span className="bg-[#4054b2]" style={{ flex: paid }} />}
                </div>
              </TableCell>
              <TableCell>{reach?.toLocaleString() ?? "—"}</TableCell>
              <TableCell>{all ? (impressions(channelRows)?.toLocaleString() ?? "—") : "—"}</TableCell>
              <TableCell>{all ? c.engagements.toLocaleString() : "—"}</TableCell>
              <TableCell>{all ? percent(c.engagements, c.reach) : "—"}</TableCell>
              <TableCell>{all ? c.clicks.toLocaleString() : "—"}</TableCell>
              <TableCell className="text-right">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    settings("previewChannel", c.channel)
                    edit(post, "09.17")
                  }}
                >
                  <ExternalLink />
                  Open
                </Button>
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
