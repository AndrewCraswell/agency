import { useState } from "react"
import { useOrganization } from "../context"
import { paidBreakdown } from "../domain/paidMetrics"
import { channelPost } from "../domain/posts"
import { totals, rankedPosts, dailyReach } from "../domain/reports"
import { formatName, type measurementPeriod, percent } from "../domain/reportSnapshot"
import { ChannelChart } from "./ChannelChart"
import { type Traffic, boostedReach, calendarDays, dailyResults, dayLabel } from "./performance"
import { PerformanceTotals, type Measure } from "./PerformanceTotals"
import { ReachTrend } from "./ReachTrend"
import { ResultsBanner } from "./ResultsBanner"
import { TopPosts } from "./TopPosts"
import { TrafficTabs } from "./TrafficTabs"

type PerformanceOverviewProps = {
  period: ReturnType<typeof measurementPeriod>
  channel?: string
  compare: boolean
}

export function PerformanceOverview({ period, channel, compare }: PerformanceOverviewProps) {
  const { id, posts, edit, go, account, nameOf, data } = useOrganization()
  const { selected, metrics, prior } = period
  const previous = compare ? period.previous : undefined
  const amounts = totals(metrics)
  const paid = metrics.some((row) => row.source === "boost") ? paidBreakdown(metrics) : undefined
  const baseline = previous ? totals(previous) : undefined
  const accounts = id === "09.03"
  const single = id === "09.05"
  const ranked = rankedPosts(posts, metrics)
  const first = ranked[0]
  const [selection, select] = useState<Traffic>("All")
  const canSplit = paid?.organicReach !== undefined
  const traffic = canSplit ? selection : "All"
  const days = dailyResults(metrics, traffic, false)

  const daily = (rows: typeof metrics, period: string) => {
    if (traffic === "All") {
      return dailyReach(rows, period)
    }

    if (boostedReach(rows) === undefined) {
      return []
    }

    const series = Object.fromEntries(dailyResults(rows, traffic, false).map((d) => [d.date, d.reach]))

    return dailyReach([{ dailyReach: series }], period)
  }

  const firstDay = days[0]?.date
  const lastDay = days.at(-1)?.date
  const end = lastDay && lastDay !== firstDay ? " – " + dayLabel(lastDay) : ""
  const labels = firstDay ? dayLabel(firstDay) + end : "All dates"
  const month = selected?.split(" ")[0]

  const measures: Measure[] = [
    { label: channel ? "Reach" : "Combined reach", value: amounts.reach, previous: baseline?.reach },
    { label: "Engagements", value: amounts.engagements, previous: baseline?.engagements },
    { label: "Followers", value: amounts.followers, previous: baseline?.followers }
  ]

  if (single) {
    measures.push({
      label: "Posts",
      value: ranked.length,
      previous: previous && new Set(previous.map((r) => r.post)).size
    })
  } else {
    measures.splice(2, 0, { label: "Link clicks", value: amounts.clicks, previous: baseline?.clicks })
  }

  const top = ranked.slice(0, 4).map(({ post, reach }) => {
    const best = metrics.filter((m) => m.post === post.id).sort((a, b) => b.reach - a.reach)[0]
    const visible = channelPost(post, best.channel)

    return {
      title: post.title,
      workspaceId: post.workspaceId,
      asset: visible.asset,
      reach,
      format: formatName(visible),
      owner: data.selected ? undefined : nameOf(post.workspaceId),
      onOpen: () => edit(post, "09.17")
    }
  })

  return (
    <div className={accounts ? "pt-[34px] space-y-7" : "pt-[15px] space-y-11"}>
      <PerformanceTotals measures={measures} period={selected} prior={prior} onExplain={() => go("09.19")} />
      {paid && (
        <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4 border-y py-4 [&_dt]:text-muted-foreground [&_dd]:font-semibold motion-safe:animate-reveal">
          <div>
            <dt>Boost spend</dt>
            <dd>{paid.spendUsd.toLocaleString("en-US", { style: "currency", currency: "USD" })}</dd>
          </div>
          <div>
            <dt>Paid reach</dt>
            <dd>{paid.reach.toLocaleString()}</dd>
          </div>
          <div>
            <dt>Organic reach</dt>
            <dd>{paid.organicReach?.toLocaleString() ?? "Unavailable"}</dd>
          </div>
          <div>
            <dt>Paid link clicks</dt>
            <dd>{paid.clicks?.toLocaleString() ?? "Unavailable"}</dd>
          </div>
        </dl>
      )}
      {accounts ? (
        <ChannelChart rows={metrics} previous={previous} />
      ) : (
        <>
          <div className="grid lg:grid-cols-[minmax(0,1.91fr)_minmax(16rem,1fr)] gap-9">
            <div className="space-y-3">
              {canSplit && <TrafficTabs value={traffic} onChange={select} label="Daily reach by source" />}
              <ReachTrend
                traffic={traffic}
                days={
                  selected
                    ? calendarDays(daily(metrics, selected), selected, previous && prior ? daily(previous, prior) : [])
                    : days.map((day) => ({ label: dayLabel(day.date), reach: day.reach }))
                }
                period={selected ?? labels}
                prior={prior}
              />
            </div>
            <TopPosts posts={top} />
          </div>
          {first && (
            <ResultsBanner
              label={(channel ?? month ?? nameOf(first.post.workspaceId)) + " results"}
              headline={
                "“" +
                first.post.title +
                "” reached " +
                first.reach.toLocaleString() +
                (channel ? " people on " + channel : " across its channels") +
                "."
              }
              insight={
                "It earned " +
                first.clicks.toLocaleString() +
                " of " +
                amounts.clicks.toLocaleString() +
                " link clicks."
              }
              action={{ label: "Create client report", onClick: () => edit(first.post, "09.08") }}
            />
          )}
        </>
      )}
      <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
        {account.demo && <span>Sample data</span>}
        <span>
          {ranked.length} {ranked.length === 1 ? "measured post" : "measured posts"}
        </span>
        <span>{percent(amounts.engagements, amounts.reach)} engagement rate</span>
        {lastDay && (
          <span>
            Daily reach through{" "}
            {new Date(lastDay + "T12:00").toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric"
            })}
          </span>
        )}
        {prior && previous && <span>Compared with posts from {prior}</span>}
      </div>
    </div>
  )
}
