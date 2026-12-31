import { Dialog, DialogContent, DialogTitle } from "@buildkitgg/shadcn/dialog"
import { useState } from "react"
import { useOrganization } from "../context"
import { clientCopy } from "../domain/clientCopy"
import { monthLabel, previousMonthLabel } from "../domain/reports"
import { captureResults } from "../domain/reportSnapshot"
import { ClientReport } from "../reports/ClientReport"
import { DownloadReport } from "../reports/DownloadReport"
import { calendarDays } from "../reports/performance"
import { PerformanceTotals } from "../reports/PerformanceTotals"
import { PeriodPicker } from "../reports/PeriodPicker"
import { ReachTrend } from "../reports/ReachTrend"
import { ResultsBanner } from "../reports/ResultsBanner"
import { TopPosts } from "../reports/TopPosts"

type ClientResultsProps = { workspaceId?: string; reportId?: string }

const labels = { reach: "Combined reach", engagements: "Engagements", clicks: "Link clicks", followers: "Followers" }
const measures = ["reach", "engagements", "clicks", "followers"] as const

export function ClientResults({ workspaceId: requestedWorkspace, reportId }: ClientResultsProps) {
  const { account, draft, queries, nameOf, now, data } = useOrganization()
  const workspaceId = requestedWorkspace ?? draft.workspaceId
  const reviewer = account.session?.access === "Reviewer"

  const reports = queries.reports
    .filter((r) => r.workspaceId === workspaceId && r.sentAt && (reviewer ? r.clientCopy : r.snapshot))
    .toSorted((a, b) => (b.sentAt ?? "").localeCompare(a.sentAt ?? ""))

  const months = reviewer
    ? []
    : Array.from({ length: 12 }, (_, i) => monthLabel(new Date(now.getFullYear(), now.getMonth() - i, 1)))

  const options = [...new Set([...months, ...reports.map((r) => r.period)])]
  const [selected, choose] = useState("")
  const previewId = account.demo ? data.preferences["resultsReport-" + workspaceId] : undefined
  const focused = reports.find((r) => r.id === (reportId ?? previewId))
  const period = options.includes(selected) ? selected : focused?.period || reports[0]?.period || months[0]
  const [expanded, toggle] = useState(false)

  if (!period) {
    return <output className="p-10">No reports have been shared yet.</output>
  }

  const report =
    (focused?.period === period ? focused : reports.find((r) => r.period === period)) ??
    (reviewer ? undefined : queries.reports.find((r) => r.workspaceId === workspaceId && r.period === period))

  const chart = report?.clientChart

  const snapshot = reviewer
    ? undefined
    : (report?.snapshot ?? captureResults(data, workspaceId, period, now.toISOString()))

  const copy = report?.clientCopy ?? (report && !reviewer ? clientCopy(data, { ...report, snapshot }) : undefined)
  const month = period.split(" ")[0]
  const prior = chart?.priorPeriod ?? snapshot?.priorPeriod ?? previousMonthLabel(period)
  const compare = !copy || copy.metrics.some((metric) => metric.detail)

  const formatted = report?.clientCopy?.metrics.map(({ label, value, detail }) => ({
    label,
    formatted: value,
    detail,
    value: undefined
  }))

  const live = measures.filter((key) => !copy || copy.metrics.some((metric) => metric.label === labels[key]))

  const totalsForPeriod =
    formatted ??
    live.map((key) => ({
      label: labels[key],
      value: snapshot?.[key],
      previous: compare ? snapshot?.previous?.[key] : undefined
    }))

  const top = chart?.topPosts ?? snapshot?.topPosts ?? []
  const currentReach = chart?.dailyReach ?? snapshot?.dailyReach
  const priorReach = chart?.prior ?? snapshot?.previous?.dailyReach
  const showReach = live.includes("reach")

  const showTop =
    top.length > 0 && (reviewer || !copy || copy.groups.some((group) => group.title === "Best posts by reach"))

  const lead = top[0] ? top[0].title + " reached the most people." : "Results for " + period
  const headline = copy?.title ?? lead
  const insight = copy?.body ?? "Reach can include the same person across channels."

  return (
    <div className="mx-auto max-w-[1226px] p-10 max-lg:p-6 max-sm:p-4">
      <header className="flex items-start flex-wrap gap-2 justify-between mb-[50px] max-lg:mb-6">
        <div>
          <h1 aria-live="polite" className="text-[29px] font-bold leading-10">
            {month} results
          </h1>
          <small className="block mt-1 text-[15px] leading-5">{nameOf(workspaceId)}</small>
        </div>
        <div className="w-[352px] max-w-full mt-1.5">
          <PeriodPicker
            label="Reporting period"
            value={period}
            options={options}
            onChange={(value) => {
              toggle(false)
              choose(value)
            }}
          />
        </div>
      </header>
      {!copy && !snapshot ? (
        <output>No measurements for posts published in {period}.</output>
      ) : (
        <div key={period} className="space-y-11 max-lg:space-y-6 motion-safe:animate-reveal">
          {totalsForPeriod.length > 0 && (
            <div className="max-sm:[&>div]:grid-cols-2 max-sm:[&>div]:gap-y-4 max-sm:[&>div]:divide-x-0">
              <PerformanceTotals
                period={period}
                prior={prior.split(" ")[1] === period.split(" ")[1] ? prior.split(" ")[0] : prior}
                measures={totalsForPeriod}
              />
            </div>
          )}
          {showReach && currentReach && (
            <div className={showTop ? "grid lg:grid-cols-[minmax(0,1.91fr)_minmax(0,1fr)] lg:gap-9" : undefined}>
              <ReachTrend
                days={calendarDays(currentReach, period, compare ? priorReach : [])}
                period={period}
                prior={compare ? prior : undefined}
              />
              {showTop && <TopPosts posts={top.map((post) => ({ ...post, workspaceId }))} />}
            </div>
          )}
          <div className="max-md:[&>div>div]:flex-wrap max-md:[&>div>div]:gap-2 max-md:[&_button]:w-full wrap-anywhere">
            <ResultsBanner
              label={month + " results"}
              headline={headline}
              insight={insight}
              action={
                copy && {
                  label: "Read " + month + "’s report",
                  onClick: () => toggle(true),
                  expanded
                }
              }
            />
          </div>
          {copy && (
            <Dialog open={expanded} onOpenChange={toggle}>
              <DialogContent className="sm:max-w-[min(94vw,960px)] max-h-[90svh] overflow-y-auto bg-muted p-3 sm:p-6">
                <header className="flex flex-wrap gap-2 items-center pr-10">
                  <DialogTitle className="grow">{copy.period} report</DialogTitle>
                  <DownloadReport copy={copy} />
                </header>
                <ClientReport copy={copy} />
              </DialogContent>
            </Dialog>
          )}
        </div>
      )}
    </div>
  )
}
