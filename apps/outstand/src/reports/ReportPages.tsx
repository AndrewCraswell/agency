import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@buildkitgg/shadcn/chart"
import { Progress } from "@buildkitgg/shadcn/progress"
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts"
import { comparison, dailyReach, previousMonthLabel, totals } from "../domain/reports"
import { enabled, sectionsFor, reportSetting, measureLabel, measures } from "../domain/reportSettings"
import { comparisonPeriod, measurementPeriod, reportDelivery } from "../domain/reportSnapshot"
import { ReportPosts, useReportPosts } from "./ReportPosts"
import { useReportContext } from "./useReportContext"

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 })
const eyebrow = "text-[11px] uppercase font-semibold tracking-widest text-[#964b2b] dark:text-orange-300"

export function useReportMonth() {
  const {
    report,
    queries: { posts, reportMetrics, metrics, reports },
    data
  } = useReportContext()

  const month = report.period.split(" ")[0]

  const previousPeriod =
    report.snapshot?.priorPeriod ??
    comparisonPeriod(report.period, data.preferences[reportSetting(report.id, "comparisonMonths")])

  const previousMonth =
    previousPeriod === previousMonthLabel(report.period) ? previousPeriod.split(" ")[0] : previousPeriod

  const last = reports.find((r) => r.workspaceId === report.workspaceId && r.period === previousPeriod && r.snapshot)
  const compare = enabled(data, report.id, "compare")

  const rows =
    report.snapshot || !compare
      ? []
      : measurementPeriod(
          posts,
          metrics.filter((row) => row.workspaceId === report.workspaceId),
          previousPeriod
        ).metrics

  const saved = report.snapshot ? report.snapshot.previous : last?.snapshot
  const before = compare ? saved : undefined
  const delivery = reportDelivery(data, report)
  const notes = data.preferences[reportSetting(report.id, "deliveryNotes")] !== "off"
  const next = enabled(data, report.id, "showNext") && data.preferences[reportSetting(report.id, "nextSteps")]

  return {
    report,
    month,
    previousMonth,
    previousPeriod,
    previous: before ?? (rows.length ? totals(rows) : undefined),
    summary: report.snapshot ?? totals(reportMetrics),
    present: !!(report.snapshot || reportMetrics.length),
    before,
    rows,
    reportMetrics,
    delivery,
    notes,
    next
  }
}

export function ReportHighlights() {
  const { report, month, previousMonth, previousPeriod, before, rows, reportMetrics, summary, present, next } =
    useReportMonth()

  const ranked = useReportPosts()
  const daily = report.snapshot?.dailyReach ?? dailyReach(reportMetrics, report.period)
  const previous = before?.dailyReach ?? dailyReach(rows, previousPeriod)
  const compare = previous.some((value) => value !== null)
  const series = daily.map((reach, i) => ({ date: month.slice(0, 3) + " " + (i + 1), reach, previous: previous[i] }))

  const { data } = useReportContext()
  const measuresShown = sectionsFor(report)
  const reach = measuresShown.includes("Reach")
  const top = reach && enabled(data, report.id, "topPosts") ? ranked[0] : undefined
  const boost = enabled(data, report.id, "boost") ? report.snapshot?.boost : undefined

  return (
    <>
      <div className="grid grid-cols-[43%_minmax(0,1fr)] gap-[7%] min-h-[437px]">
        <div className="space-y-11">
          <h1 className="font-serif font-medium text-4xl">What worked</h1>
          {top ? <ReportPosts rows={ranked} /> : <p>{report.body}</p>}
        </div>
        {reach ? (
          <div className="pt-[35px]">
            <h3 className="mb-10">
              Daily reach in {month}
              {compare ? " compared with " + previousMonth : ""}
            </h3>
            {daily.some((value) => value !== null) ? (
              <ChartContainer
                className="w-full h-[266px]"
                config={{
                  reach: { label: month, color: "#b14521" },
                  previous: { label: previousMonth, color: "#b9b7ce" }
                }}
              >
                <LineChart data={series} margin={{ right: 34, top: 2 }}>
                  <CartesianGrid vertical={false} />
                  <XAxis dataKey="date" interval="preserveStartEnd" minTickGap={35} tickLine={false} axisLine={false} />
                  <YAxis
                    tickCount={5}
                    domain={[0, "auto"]}
                    width={48}
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={(n) => compact.format(n)}
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  {compare && (
                    <Line
                      dataKey="previous"
                      stroke="var(--color-previous)"
                      strokeDasharray="6 5"
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                  )}
                  <Line
                    dataKey="reach"
                    stroke="var(--color-reach)"
                    strokeWidth={3}
                    dot={daily.filter((value) => value !== null).length === 1}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ChartContainer>
            ) : (
              <p>No daily measurements for {month}.</p>
            )}
          </div>
        ) : (
          <section className="space-y-4">
            <h2>Results for {month}</h2>
            {present ? (
              measuresShown.map((label) => (
                <p key={label} className="flex justify-between gap-2 border-b py-3">
                  {measureLabel(label)}{" "}
                  <strong>
                    {{
                      Reach: summary.reach,
                      Engagements: summary.engagements,
                      Clicks: summary.clicks,
                      Followers: summary.followers
                    }[label].toLocaleString()}
                  </strong>
                </p>
              ))
            ) : (
              <p>No measurements for {month}.</p>
            )}
          </section>
        )}
      </div>
      <div className="grid grid-cols-2 gap-8 pt-9 border-t min-h-[218px]">
        <section className="space-y-4">
          {boost ? (
            <>
              <h3 className={eyebrow}>Paid and organic</h3>
              <h2>
                ${boost.spendUsd.toLocaleString()} spent on {boost.title}
              </h2>
              {reach && (
                <p>
                  Paid reach was {boost.reach.toLocaleString()}.{" "}
                  {report.snapshot?.paid?.organicReach !== undefined
                    ? "Organic reach was " + report.snapshot.paid.organicReach.toLocaleString() + "."
                    : "It is included in combined reach."}
                </p>
              )}
              {sectionsFor(report).includes("Clicks") && report.snapshot?.paid?.clicks !== undefined && (
                <p>{report.snapshot.paid.clicks.toLocaleString()} paid link clicks</p>
              )}
            </>
          ) : (
            <>
              {(top || measuresShown.includes("Clicks")) && (
                <h3 className={eyebrow}>
                  {reach && measuresShown.includes("Clicks") ? "Reach and clicks" : "Highlights"}
                </h3>
              )}
              {present && measuresShown.includes("Clicks") && (
                <h2>
                  {summary.clicks.toLocaleString()} link clicks in {month}
                </h2>
              )}
              {top && (
                <p>
                  “{top.title}” led the month with a combined reach of {top.reach.toLocaleString()}.
                </p>
              )}
            </>
          )}
        </section>
        <section className="space-y-4">
          <h3 className={eyebrow}>{next ? "Next steps" : "Your summary"}</h3>
          <p className="whitespace-pre-wrap wrap-anywhere text-base">{next || report.body}</p>
        </section>
      </div>
    </>
  )
}

export function EditorialPage() {
  const { data } = useReportContext()
  const { report, month, previousMonth, previous, summary, present, delivery, notes, next } = useReportMonth()
  const sections = sectionsFor(report)
  const goal = Number(data.preferences[reportSetting(report.id, "target")])
  const primary = measures.find((m) => m === data.preferences[reportSetting(report.id, "goal")]) ?? "Clicks"

  const formats =
    delivery && (["Social", "Text", "Article"] as const).map((f) => f + " (" + delivery.formats[f] + ")").join(", ")

  const fields = { Reach: "reach", Engagements: "engagements", Clicks: "clicks", Followers: "followers" } as const

  const amount = summary[fields[primary]]
  const scale = Math.max(amount, goal) * 1.1

  return (
    <div className="px-10">
      <div className="pt-[30px]">
        <p className={eyebrow}>{month} in review</p>
        <h1 className="font-serif font-medium text-[48px] leading-[1.16] wrap-anywhere pt-9">{report.title}</h1>
        <p className="whitespace-pre-wrap wrap-anywhere text-xl leading-[27px] mt-7 max-w-[851px] min-h-[54px]">
          {report.body}
        </p>
      </div>
      {present && sections.includes(primary) && (
        <div className="bg-[#f4e9da] dark:bg-muted rounded-xl mt-[43px] min-h-[118px] flex flex-wrap gap-6 items-start p-5">
          <div className="min-w-[32%] space-y-2 [&_p]:text-[15px] [&_p]:font-semibold [&_p]:text-[#964b2b] dark:[&_p]:text-orange-300">
            <h2 className="text-[22px] font-bold">
              {amount.toLocaleString()} {measureLabel(primary).toLowerCase()}
            </h2>
            {amount === goal && goal > 0 && <p>Target met</p>}
            {goal > 0 && amount !== goal && (
              <p>
                {Math.abs(amount - goal).toLocaleString()} {amount >= goal ? "above" : "below"} target
              </p>
            )}
          </div>
          {goal > 0 ? (
            <div className="grow min-w-48 grid gap-4 pt-6 pr-[55px] font-semibold">
              <div className="relative">
                <Progress
                  className="h-3.5 [&_[data-slot=progress-track]]:h-3.5 [&_[data-slot=progress-track]]:bg-[#ddc6ad] [&_[data-slot=progress-indicator]]:bg-[#995c37]"
                  aria-label={measureLabel(primary) + " target"}
                  aria-valuetext={amount.toLocaleString() + " against a target of " + goal.toLocaleString()}
                  value={(100 * amount) / scale}
                />
                <span
                  aria-hidden
                  className="absolute -top-2 border-l-2 h-8 border-[#38251d]"
                  style={{ left: (100 * goal) / scale + "%" }}
                />
              </div>
              <span className="text-right">Target of {goal.toLocaleString()}</span>
            </div>
          ) : (
            <p>Across all measured channels in {month}.</p>
          )}
        </div>
      )}
      <div className="flex flex-wrap gap-6 pt-[52px] pb-7 min-h-48 [&_strong]:block [&_h3]:text-base [&_p]:text-[#964b2b] dark:[&_p]:text-orange-300">
        {present &&
          sections
            .filter((s) => s !== primary)
            .map((label) => {
              const key = fields[label]
              const value = summary[key]
              const baseline = previous?.[key]

              return (
                <div className="flex-1 min-w-44 space-y-3" key={label}>
                  <strong className="text-4xl font-semibold">
                    {key === "reach" ? compact.format(value) : value.toLocaleString()}
                  </strong>
                  <h3>{key === "reach" ? "Combined reach" : label}</h3>
                  {baseline !== undefined && (
                    <p>
                      {comparison(value, baseline)} vs {previousMonth}
                    </p>
                  )}
                </div>
              )
            })}
        {!present && <p>No measurements for {report.period}.</p>}
        {delivery && notes && delivery.planned > 0 && (
          <div className="flex-1 min-w-44 space-y-3">
            <strong className="text-4xl font-semibold">
              {delivery.published} of {delivery.planned}
            </strong>
            <h3>Planned posts live</h3>
            {notes && <p>{formats}</p>}
          </div>
        )}
      </div>
      {next && (
        <div className="flex gap-8 pt-7 border-t">
          <h3 className={eyebrow + " w-[150px] shrink-0"}>Next steps</h3>
          <p className="text-lg whitespace-pre-wrap wrap-anywhere">{next}</p>
        </div>
      )}
      <footer className="pt-7 pb-6 [&_small]:text-[#964b2b] dark:[&_small]:text-orange-300">
        <small>
          Reach adds up results across channels. A person can count more than once. Prepared by {data.name}.
        </small>
      </footer>
    </div>
  )
}
