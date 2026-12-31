import { Button } from "@buildkitgg/shadcn/button"
import { Download, Eye, Megaphone } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import type { Post } from "../domain/model"
import { totals } from "../domain/reports"
import { formatName, percent } from "../domain/reportSnapshot"
import { Channels } from "../planner/Channels"
import { Artwork } from "../ui/Artwork"
import { Insight } from "./Insight"
import {
  boostedReach,
  dailyResults,
  dayLabel,
  impressions,
  sourceReach,
  type Results,
  type Traffic
} from "./performance"
import { PerformanceTotals, type Measure } from "./PerformanceTotals"
import { PostChannels } from "./PostChannels"
import { TrafficTabs } from "./TrafficTabs"

type PostPerformanceProps = { post: Post; metrics: Results }

export function PostPerformance({ post, metrics }: PostPerformanceProps) {
  const { edit, go, account, queries } = useOrganization()
  const [traffic, select] = useState<Traffic>("All")
  const format = formatName(post)
  const paid = boostedReach(metrics)
  const dates = dailyResults(metrics, traffic, false)
  const all = traffic === "All"
  const summary = totals(metrics)

  const previous = queries.posts
    .filter(
      (p) =>
        p.id !== post.id &&
        p.workspaceId === post.workspaceId &&
        p.status === "Published" &&
        p.date < post.date &&
        formatName(p) === format &&
        queries.analytics.some((m) => m.post === p.id)
    )
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 10)

  const baseline = queries.analytics.filter((row) => previous.some((p) => p.id === row.post))
  const before = totals(baseline)
  const baselineReach = sourceReach(baseline, traffic)
  const beforeViews = impressions(baseline)
  const average = (n: number | undefined) => (n === undefined || !previous.length ? undefined : n / previous.length)

  const reachLabel = metrics.length > 1 ? "Combined reach" : "Reach"

  const measures: Measure[] = [
    {
      label: all ? reachLabel : traffic + " reach",
      value: sourceReach(metrics, traffic),
      previous: average(baselineReach)
    },
    { label: "Impressions", value: all ? impressions(metrics) : undefined, previous: average(beforeViews) },
    { label: "Engagements", value: all ? summary.engagements : undefined, previous: average(before.engagements) },
    {
      label: "Engagement rate",
      value: undefined,
      formatted: all ? percent(summary.engagements, summary.reach) : undefined
    },
    { label: "Link clicks", value: all ? summary.clicks : undefined, previous: average(before.clicks) }
  ]

  const budget = paid ? "Boost again" : "Plan a boost"

  return (
    <div className="pt-[9px]">
      <header className="flex gap-3.5 items-center pb-[25px] border-b">
        <div className="size-[74px] shrink-0 mr-1.5">
          <Artwork post={post} cover />
        </div>
        <div className="grow min-w-0">
          <h1 className="truncate font-bold leading-9">{post.title}</h1>
          <small className="mt-2.5 flex items-center gap-3 text-[13px]">
            <Channels names={metrics.map((m) => m.channel)} />
            {format} published {dayLabel(post.date)}
          </small>
        </div>
        <Button className="relative text-[13px] w-41" variant="outline" onClick={() => edit(post, "09.17")}>
          <Eye className="absolute left-3" />
          View full post
        </Button>
        <Button className="relative text-[13px] w-31" variant="outline" onClick={() => edit(post, "09.06")}>
          <Download className="absolute left-3" />
          Export
        </Button>
        {import.meta.env.DEV && post.format !== "Article" && account.session?.access !== "Contributor" && (
          <Button
            className="relative text-[13px] w-40 pl-8"
            onClick={() => edit(post, "06.08")}
            title="Manage simulated boosts and paid results"
          >
            <Megaphone className="absolute left-3" />
            {budget}
          </Button>
        )}
      </header>
      <div className="flex items-center gap-12 pt-2.5 pb-[30px]">
        <h3 className="text-base">
          {dates.length ? "First " + dates.length + (dates.length === 1 ? " day" : " days") : "Post results"}
        </h3>
        {previous.length > 0 && (
          <span className="text-muted-foreground">
            Compared with {previous.length} earlier {previous.length === 1 ? "post" : "posts"} in this format
          </span>
        )}
        {paid !== undefined && (
          <div className="ml-auto w-[325px]">
            <TrafficTabs label="Reach source" value={traffic} onChange={select} />
          </div>
        )}
      </div>
      <PerformanceTotals measures={measures} onExplain={() => edit(post, "09.19")} />
      <div className="mt-[30px] mb-6">
        <Insight metrics={metrics} traffic={traffic} />
      </div>
      <PostChannels post={post} rows={metrics} traffic={traffic} />
      <div className="flex justify-between items-center gap-5 pt-5">
        <small>
          {all
            ? "Reach adds up the channels. People can count more than once. Engagement rate is engagements divided by reach."
            : "Only reach is available by source. Choose All for the other measurements."}
        </small>
        <Button variant="link" size="sm" onClick={() => go("09.02")}>
          Back to posts
        </Button>
      </div>
    </div>
  )
}
