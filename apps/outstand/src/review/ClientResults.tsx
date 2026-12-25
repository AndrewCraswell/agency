import { useState } from "react"
import { useOrganization } from "../context"
import { monthLabel, dailyReach, totals, previousMonthLabel } from "../domain/reports"
import { topPosts } from "../domain/reportSnapshot"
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
    .filter((r) => r.workspaceId === workspaceId && r.sentAt && r.snapshot)
    .toSorted((a, b) => (b.sentAt ?? "").localeCompare(a.sentAt ?? ""))

  const months = reviewer
    ? []
    : Array.from({ length: 12 }, (_, i) => monthLabel(new Date(now.getFullYear(), now.getMonth() - i, 1)))

  const options = [...new Set([...months, ...reports.map((r) => r.period)])]
  const [selected, choose] = useState("")
  const previewId = account.demo ? data.preferences["resultsReport-" + workspaceId] : undefined
  const focused = reports.find((r) => r.id === (reportId ?? previewId))
  const period = selected || focused?.period || reports[0]?.period || months[0]
  const [expanded, toggle] = useState(false)

  if (!period) {
    return <p>No reports have been shared yet.</p>
  }

  const report =
    reports.find((r) => r.period === period) ??
    queries.reports.find((r) => r.workspaceId === workspaceId && r.period === period)

  const snapshot = report?.sentAt ? report.snapshot : undefined
  const month = period.split(" ")[0]
  const prior = previousMonthLabel(period)
  const published = queries.posts.filter((p) => p.workspaceId === workspaceId && p.status === "Published" && p.date)
  const posts = published.filter((p) => monthLabel(new Date(p.date)) === period)
  const ids = new Set(posts.map((p) => p.id))
  const priorIds = new Set(published.filter((p) => monthLabel(new Date(p.date)) === prior).map((p) => p.id))
  const measurements = queries.results(workspaceId)
  const rows = measurements.filter((m) => ids.has(m.post))
  const previous = snapshot ? [] : measurements.filter((m) => priorIds.has(m.post))
  const metrics = snapshot ?? totals(rows)
  const before = snapshot?.previous ?? (previous.length ? totals(previous) : undefined)
  const top = snapshot?.topPosts ?? topPosts(posts, rows)
  const currentReach = snapshot?.dailyReach ?? dailyReach(rows, period)
  const priorReach = snapshot?.previous?.dailyReach ?? (previous.length ? dailyReach(previous, prior) : [])

  const lead = top[0] ? top[0].title + " reached the most people." : "Results for " + period
  const headline = snapshot && report ? report.title : lead

  const insight = snapshot && report ? report.body : "Reach can include the same person across channels."

  return (
    <div className="mx-auto max-w-[1226px] p-10">
      <header className="flex items-start justify-between mb-[50px]">
        <div>
          <h1 className="text-[29px] font-bold leading-10">{month} results</h1>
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
      {!snapshot && !rows.length ? (
        <p>No measurements for posts published in {period}.</p>
      ) : (
        <div className="space-y-11">
          <PerformanceTotals
            period={period}
            prior={prior}
            measures={measures.map((key) => ({ label: labels[key], value: metrics[key], previous: before?.[key] }))}
          />
          <div className="grid grid-cols-[minmax(0,1.91fr)_1fr] gap-9">
            <ReachTrend days={calendarDays(currentReach, period, priorReach)} period={period} prior={prior} />
            <TopPosts posts={top.map((post) => ({ ...post, workspaceId }))} />
          </div>
          <ResultsBanner
            label={month + " results"}
            headline={headline}
            insight={insight}
            action={
              report && {
                label: expanded ? "Close report" : "Read " + month + "’s report",
                onClick: () => toggle(!expanded),
                expanded
              }
            }
          >
            {expanded && report && (
              <section className="border-t pt-4">
                <h2>
                  {nameOf(workspaceId)} / {report.period}
                </h2>
                {!snapshot && (
                  <>
                    <h3>{report.title}</h3>
                    <p className="whitespace-pre-wrap">{report.body}</p>
                  </>
                )}
                <div className="grid gap-3 mt-4">
                  {measures.map((key) => (
                    <div key={key} className="grid grid-cols-3">
                      <b>{labels[key]}</b>
                      <span>
                        {period} — {metrics[key].toLocaleString()}
                      </span>
                      <span>
                        {prior} — {before?.[key].toLocaleString() ?? "No data"}
                      </span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </ResultsBanner>
        </div>
      )}
    </div>
  )
}
