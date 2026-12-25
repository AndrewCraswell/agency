import { Button } from "@buildkitgg/shadcn/button"
import { Progress } from "@buildkitgg/shadcn/progress"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@buildkitgg/shadcn/table"
import { ArrowDown, ArrowUp, ChevronRight, Info } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { byChannel, totals } from "../domain/reports"
import { Channels } from "../planner/Channels"
import { count, type Results } from "./performance"

type ChannelChartProps = { rows: Results; previous?: Results }

export function ChannelChart({ rows, previous }: ChannelChartProps) {
  const { go, settings, data } = useOrganization()
  const [descending, toggle] = useState(true)
  const channels = byChannel(rows)
  const before = byChannel(previous ?? [])
  const total = totals(rows).reach
  const countLabel = data.selected ? "account" : "channel"

  function onOpen(channel: string) {
    settings("analyticsChannel", channel)
    go(channel === "Instagram" ? "09.05" : "09.01")
  }

  return (
    <section>
      <div className="mb-[18px] flex items-center justify-between">
        <h2>
          {channels.length} {countLabel}
          {channels.length === 1 ? "" : "s"} with results
        </h2>
        <Button
          className="relative w-[194px] pl-8 text-[13px] font-semibold"
          variant="outline"
          onClick={() => go("09.19")}
        >
          <Info className="absolute left-3" />
          How metrics work
        </Button>
      </div>
      <Table aria-label="Results by channel">
        <TableHeader className="bg-muted [&_th]:h-11 [&_th]:px-3 [&_th]:text-[13px] [&_th]:text-muted-foreground">
          <TableRow>
            <TableHead className="w-[22%] capitalize">{countLabel}</TableHead>
            <TableHead className="w-[16.5%]">Followers</TableHead>
            <TableHead className="w-[14%]">Change</TableHead>
            <TableHead className="w-[14.5%]" aria-sort={descending ? "descending" : "ascending"}>
              <Button className="px-0 text-[13px]" variant="ghost" onClick={() => toggle(!descending)}>
                Reach{descending ? <ArrowDown className="text-primary" /> : <ArrowUp className="text-primary" />}
              </Button>
            </TableHead>
            <TableHead className="w-[16%]">Engagements</TableHead>
            <TableHead>Clicks</TableHead>
            <TableHead>
              <span className="sr-only">Details</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody
          className={
            channels.length > 4 ? "[&_td]:h-[68px] [&_td]:px-3 border-b" : "[&_td]:h-[86px] [&_td]:px-3 border-b"
          }
        >
          {(descending ? channels : channels.toReversed()).map((c) => {
            const prior = before.find((row) => row.channel === c.channel)

            return (
              <TableRow key={c.channel}>
                <TableCell>
                  <Button variant="ghost" className="px-0 gap-3 font-semibold" onClick={() => onOpen(c.channel)}>
                    <Channels names={[c.channel]} />
                    {c.channel}
                  </Button>
                </TableCell>
                <TableCell>{c.followers.toLocaleString()}</TableCell>
                <TableCell title={prior ? undefined : "No comparison period"}>
                  {prior ? (c.followers - prior.followers).toLocaleString("en-US", { signDisplay: "exceptZero" }) : "—"}
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-3">
                    <span className="min-w-12" title={c.reach.toLocaleString()}>
                      {count(c.reach)}
                    </span>
                    <Progress
                      className="w-[72px]"
                      value={total ? (100 * c.reach) / total : 0}
                      aria-label={c.channel + " share of reach"}
                    />
                  </div>
                </TableCell>
                <TableCell title={c.engagements.toLocaleString()}>{count(c.engagements)}</TableCell>
                <TableCell>{c.clicks.toLocaleString()}</TableCell>
                <TableCell className="text-right">
                  <Button
                    aria-label={"View " + c.channel + " results"}
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => onOpen(c.channel)}
                  >
                    <ChevronRight />
                  </Button>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      <p className="mt-8 flex items-center gap-3 p-3.5 rounded-lg bg-secondary text-secondary-foreground text-[13px]">
        <Info size={16} className="shrink-0" />
        Combined reach adds up the channel totals. People who see posts on two networks can count twice.
      </p>
    </section>
  )
}
