import { Button } from "@buildkitgg/shadcn/button"
import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { CalendarCheck, ChartNoAxesCombined, Download, Info } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { previousMonthLabel } from "../domain/reports"
import { measurementPeriod } from "../domain/reportSnapshot"
import { EmptyState } from "../ui/EmptyState"
import { AnalyticsData } from "./AnalyticsData"
import { PerformanceOverview } from "./PerformanceOverview"
import { PeriodPicker } from "./PeriodPicker"
import { PostPerformance } from "./PostPerformance"
import { PostResults } from "./PostResults"
import { ReportDetail } from "./ReportDetail"
import { ReportList } from "./ReportList"
import { VideoComparison } from "./VideoComparison"

const titles = [
  ["09.01", "Overview"],
  ["09.02", "Posts"],
  ["09.03", "Accounts"]
]

export function Reports() {
  const { queries, id, settings, go, data, select, posts, draft } = useOrganization()
  const [compare, setCompare] = useState(true)

  if (id === "09.07") {
    return <ReportList />
  }

  if (id === "09.09") {
    return queries.report ? <ReportDetail key={queries.report.id} /> : <ReportList />
  }

  const channel = id === "09.05" ? "Instagram" : queries.channel
  const period = measurementPeriod(posts, queries.results(undefined, channel), data.preferences.analyticsMonth)
  const { months, selected, metrics, prior, previous } = period
  const detail = id === "09.04" || id === "09.16"
  const listing = id === "09.02" || id === "09.20"
  const accounts = id === "09.03"
  const comparable = months.find((month) => months.includes(previousMonthLabel(month)))
  const comparison = previous ? selected : comparable
  const home = id === "09.01" ? "09.01" : "09.03"
  const section = listing ? "09.02" : home

  if (id === "09.21") {
    return <VideoComparison rows={metrics} />
  }

  if (detail) {
    const post =
      posts.find((p) => p.id === draft.id && metrics.some((m) => m.post === p.id)) ??
      posts.find((p) => metrics.some((m) => m.post === p.id))

    if (post) {
      return <PostPerformance key={post.id} post={post} metrics={metrics.filter((m) => m.post === post.id)} />
    }
  }

  function onChannel(value: string) {
    settings("analyticsChannel", value)

    if (id === "09.05" && value !== "Instagram") {
      go(value ? "09.01" : "09.03")
    }
  }

  return (
    <>
      <div className="flex items-center gap-3.5 flex-wrap pt-[13px]">
        <h1 className="grow font-bold text-[29px]">{id === "09.05" ? "Instagram" : "Performance"}</h1>
        <NativeSelect
          className="w-[170px] [&_select]:h-10"
          aria-label="Results by channel"
          value={channel ?? ""}
          onChange={(e) => onChannel(e.target.value)}
        >
          <NativeSelectOption value="">All accounts</NativeSelectOption>
          {[...new Set([...queries.channels, ...(channel ? [channel] : [])])].map((value) => (
            <NativeSelectOption key={value} value={value}>
              {value}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <div className="w-[218px]">
          <PeriodPicker
            label="Posts published in"
            value={selected ?? "All dates"}
            options={["All dates", ...months]}
            onChange={(v) => settings("analyticsMonth", v)}
          />
        </div>
        <Button
          variant="outline"
          className="min-[1281px]:w-[185px] relative text-[13px] font-semibold pl-8"
          disabled={!metrics.length}
          onClick={() => {
            if (id === "09.05") {
              settings("analyticsChannel", "Instagram")
            }

            go("09.06")
          }}
        >
          <Download className="absolute left-3" />
          Export results
        </Button>
      </div>
      <div className="flex justify-between items-center border-b pb-2 pt-1.5">
        <Tabs value={section} onValueChange={(page) => go(page)}>
          <TabsList aria-label="Performance views" variant="line" className="p-0 gap-[61px]">
            {titles.map(([dest, name]) => (
              <TabsTrigger
                key={dest}
                value={dest}
                className="w-[65px] flex-none p-0 justify-start data-active:text-primary after:bg-primary"
              >
                {name}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <AnalyticsData key={data.selected + String(channel)} rows={metrics} channel={channel} period={selected} />
        {accounts && comparison && (
          <Button
            variant="outline"
            aria-pressed={!!previous && compare}
            className="relative w-72 min-[1281px]:w-[348px] text-[13px] pl-8 font-semibold aria-pressed:bg-secondary aria-pressed:text-secondary-foreground"
            onClick={() => {
              if (previous) {
                setCompare(!compare)
              } else {
                settings("analyticsMonth", comparison)
                setCompare(true)
              }
            }}
          >
            <CalendarCheck className="absolute left-3" />
            {previous && prior
              ? (compare ? "Comparing with " : "Compare with ") + prior.split(" ")[0]
              : "Compare " + comparison.split(" ")[0] + " with " + previousMonthLabel(comparison).split(" ")[0]}
          </Button>
        )}
        {!accounts && (
          <Button
            className="relative w-[194px] pl-8 text-[13px] font-semibold"
            variant="outline"
            onClick={() => go("09.19")}
          >
            <Info className="absolute left-3" />
            How metrics work
          </Button>
        )}
      </div>
      {!metrics.length ? (
        <EmptyState
          icon={ChartNoAxesCombined}
          title="No results yet"
          description="Results appear after published posts have measurements."
          action={data.selected ? "Show all workspaces" : "View accounts"}
          onClick={() => (data.selected ? select("") : go("11.01"))}
        />
      ) : (
        <section key={(channel || "all") + String(selected)} className="motion-safe:animate-reveal">
          {listing ? (
            <PostResults rows={metrics} period={selected} />
          ) : (
            <PerformanceOverview period={period} channel={channel} compare={!accounts || compare} />
          )}
        </section>
      )}
    </>
  )
}
