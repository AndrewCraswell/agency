import { Card, CardHeader, CardTitle, CardContent } from "@buildkitgg/shadcn/card"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { useState } from "react"
import { useOrganization } from "../context"
import { boostedReach, dayLabel, sourceReach, type Results, type Traffic } from "./performance"
import { ReachChart } from "./ReachChart"
import { ReachDistribution } from "./ReachDistribution"

type InsightProps = { metrics: Results; traffic: Traffic }

export function Insight({ metrics, traffic }: InsightProps) {
  const { id } = useOrganization()
  const [mode, select] = useState(id === "09.16" ? "Cumulative" : "Daily")
  const paid = boostedReach(metrics)
  const all = sourceReach(metrics, "All") ?? 0
  const dates = metrics.flatMap((r) => Object.keys(r.boost?.dailyReach ?? {})).sort()
  const range = dates.length ? dayLabel(dates[0]) + " – " + dayLabel(dates[dates.length - 1]) : ""
  const spent = metrics.reduce((total, m) => total + (m.boost?.spendUsd ?? 0), 0)
  const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0 })

  const channels = metrics
    .filter((m) => m.boost)
    .map((m) => m.channel)
    .join(", ")

  const sources = [
    { label: "Organic", reach: all - (paid ?? 0), color: "bg-primary" },
    { label: "Boosted", reach: paid ?? 0, color: "bg-[#4054b2]" }
  ]

  const legend = sources.filter((s) => traffic === "All" || traffic === s.label)
  const parts = sources.filter((s) => s.reach > 0)

  return (
    <div className="grid grid-cols-[minmax(0,1.54fr)_minmax(17rem,1fr)] gap-[22px]">
      <Card className="py-3 gap-3 min-h-[289px]">
        <CardHeader className="px-5">
          <div className="flex justify-between items-center">
            <CardTitle className="text-lg font-semibold">Reach over time</CardTitle>
            <Tabs value={mode} onValueChange={select}>
              <TabsList className="w-[249px] max-lg:w-44 [&_button]:text-[13px]" aria-label="Time series">
                <TabsTrigger value="Daily">Daily</TabsTrigger>
                <TabsTrigger value="Cumulative">Cumulative</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </CardHeader>
        <CardContent className="px-5">
          <ReachChart rows={metrics} cumulative={mode === "Cumulative"} traffic={traffic} />
          <div className="flex items-center flex-wrap gap-x-8 gap-y-2 text-xs text-muted-foreground mt-1.5 px-1">
            {mode === "Cumulative" && "Running total of new reach by channel."}
            {mode === "Daily" && paid === undefined && "Daily reach"}
            {mode === "Daily" && paid !== undefined && (
              <>
                {legend.map((s) => (
                  <span key={s.label} className="flex items-center gap-2">
                    <span className={"size-2 rounded-full " + s.color} />
                    {s.label}
                  </span>
                ))}
                {range && traffic !== "Organic" && (
                  <span className="ml-auto">
                    {channels} boost, {range}
                  </span>
                )}
              </>
            )}
          </div>
        </CardContent>
      </Card>
      <Card className="py-3.5 gap-6">
        <CardHeader className="px-[22px]">
          <CardTitle className="text-lg font-semibold">Where reach came from</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-[22px] px-[22px]">
          {paid === undefined || !all ? (
            <ReachDistribution rows={metrics} />
          ) : (
            <>
              <div className="h-[17px] rounded-md overflow-hidden flex divide-x-2 divide-background">
                {parts.map((s) => (
                  <span key={s.label} style={{ flex: s.reach }} className={s.color} />
                ))}
              </div>
              <div className="grid gap-3.5">
                {sources.map((s) => (
                  <div key={s.label} className="grid grid-cols-[10px_1fr_30%_14%] gap-3 items-center font-semibold">
                    <span className={"size-2.5 rounded-full " + s.color} />
                    <span>{s.label}</span>
                    <span>{s.reach.toLocaleString()}</span>
                    <span className="text-muted-foreground font-medium">{Math.round((100 * s.reach) / all)}%</span>
                  </div>
                ))}
              </div>
              {paid > 0 && (
                <div className="border-t pt-4 space-y-2.5">
                  <h3 className="text-base">
                    {currency.format(spent)} spent on {channels}
                  </h3>
                  <p className="text-muted-foreground">
                    {range} at {currency.format((spent * 1000) / paid)} per 1,000 reached
                  </p>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
