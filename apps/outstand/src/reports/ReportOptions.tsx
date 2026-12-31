import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Eye, ChevronLeft, CalendarClock, CircleCheck, Link } from "lucide-react"
import { useState } from "react"
import { refreshReport } from "../application/reportDrafts"
import { periodStart, previousMonthLabel } from "../domain/reports"
import {
  enabled,
  reportExtras,
  reportSetting,
  sectionsFor,
  saveLayout,
  validLayout,
  type ReportLayout
} from "../domain/reportSettings"
import { measurementPeriod } from "../domain/reportSnapshot"
import { Choice } from "../ui/Choice"
import { Face } from "../ui/Face"
import { LayoutPicker } from "./LayoutPicker"
import { LinkAccess } from "./LinkAccess"
import { dateRange } from "./performance"
import { ReportReceipts } from "./ReportReceipts"
import { useReportContext } from "./useReportContext"

export function ReportOptions({ parent }: { parent: string }) {
  const { id, queries, report, go, change, data, nameOf, flush, now } = useReportContext()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(false)

  const [options, update] = useState<ReportLayout>(() => ({
    comparisonMonths: Number(data.preferences[reportSetting(report.id, "comparisonMonths")]) || 1,
    layout: data.preferences[reportSetting(report.id, "layout")] || "Visual",
    target: data.preferences[reportSetting(report.id, "target")] || "",
    goal: data.preferences[reportSetting(report.id, "goal")] || "Clicks",
    sections: sectionsFor(report),
    extras: Object.fromEntries(reportExtras.map(([key]) => [key, enabled(data, report.id, key)])),
    deliveryNotes: enabled(data, report.id, "deliveryNotes"),
    boost: enabled(data, report.id, "boost")
  }))

  const baseline = previousMonthLabel(report.period, options.comparisonMonths)
  const { history } = measurementPeriod(queries.posts, queries.results(report.workspaceId), report.period)

  const comparisons = [
    ...new Set([
      previousMonthLabel(report.period),
      ...history.filter((month) => periodStart(month) >= periodStart(previousMonthLabel(report.period, 120))),
      baseline
    ])
  ]

  const workspaceName = nameOf(report.workspaceId)
  const month = report.period.split(" ")[0]

  const cover =
    report.snapshot?.topPosts.find((row) => row.asset)?.asset ||
    queries.posts.find((p) => p.workspaceId === report.workspaceId && p.asset)?.asset

  const image = data.media.find((m) => m.id === cover && m.workspaceId === report.workspaceId)

  async function preview() {
    if (saving || !validLayout(options)) {
      return
    }

    setSaving(true)
    setError(false)

    try {
      const saved = change((w) => {
        if (!saveLayout(w, report.id, options)) {
          return false
        }

        return (
          options.comparisonMonths === (Number(data.preferences[reportSetting(report.id, "comparisonMonths")]) || 1) ||
          refreshReport(w, report.id, now)
        )
      })

      if (saved && (await flush())) {
        go(options.layout === "Editorial" ? "09.14" : "09.10")
      } else {
        setError(true)
      }
    } catch {
      setError(true)
    } finally {
      setSaving(false)
    }
  }

  if (id === "09.15" || report.sentAt) {
    const recurring = data.preferences[reportSetting(report.id, "repeat")] === "on"
    const date = report.sentAt || report.delivery
    const status = recurring || date ? "Scheduled" : "Draft"

    const fallback = recurring
      ? data.preferences[reportSetting(report.id, "schedule")] || "Monthly"
      : "No date selected"

    const delivery = date
      ? new Date(date + "T12:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
      : fallback

    return (
      <>
        <p className="text-base text-muted-foreground wrap-anywhere">
          {report.sentAt
            ? "Delivery recorded for " + workspaceName + "."
            : "Delivery settings for " + workspaceName + "."}
        </p>
        <section className="border rounded-xl px-5 py-5 grid gap-5 mt-5">
          <div className="flex gap-4 items-center [&>span:first-child]:size-9">
            <Face name={workspaceName} large />
            <div className="grow min-w-0 space-y-1">
              <h2 className="text-base wrap-anywhere">{workspaceName}</h2>
              <small>{dateRange(report.period)}</small>
            </div>
            <Badge variant={report.sentAt ? "secondary" : "outline"} className="min-w-20 h-6 rounded-lg">
              {report.sentAt ? (
                <>
                  <CircleCheck />
                  Sent
                </>
              ) : (
                status
              )}
            </Badge>
          </div>
          <div className="grid sm:grid-cols-[minmax(0,1fr)_9rem] gap-3 border-t pt-5 font-semibold [&_small]:font-normal">
            <div className="grid gap-2 wrap-anywhere">
              <small>{report.sentAt ? "Sent to" : "Send to"}</small>
              {report.recipient || "No recipient selected"}
            </div>
            <div className="grid gap-2 content-start">
              <small>{report.sentAt ? "Delivered" : "Preferred date"}</small>
              <span>{delivery}</span>
            </div>
          </div>
        </section>
        <ReportReceipts key={"receipts-" + report.id} />
        <LinkAccess historyOnly key={report.id} />
        <p className="flex items-center gap-3 mt-auto p-3.5 text-[13px] bg-secondary text-secondary-foreground rounded-lg">
          <CalendarClock size={16} className="shrink-0" />
          Scheduled deliveries use the test inbox. You can also share a read-only link.
        </p>
        <footer className="flex flex-wrap items-center gap-3.5 pt-6 max-sm:[&_button]:grow">
          <Button className="min-w-40 relative pl-8" variant="outline" onClick={() => go("09.12")}>
            <Link className="absolute left-3" />
            Share report
          </Button>
          <div className="grow max-sm:hidden" />
          <Button
            variant="outline"
            className="min-w-32"
            onClick={() => go(options.layout === "Editorial" ? "09.14" : "09.10")}
          >
            View report
          </Button>
          <Button className="min-w-28" onClick={() => go(parent)}>
            Done
          </Button>
        </footer>
      </>
    )
  }

  return (
    <>
      <div className="flex gap-4 items-center mt-2 mb-5 [&>span:first-child]:size-9">
        <Face name={workspaceName} large />
        <div>
          <h2 className="text-base wrap-anywhere">{workspaceName}</h2>
          <small>
            {report.period}
            {options.extras?.compare && history.includes(baseline) ? " compared with " + baseline : ""}
          </small>
        </div>
      </div>
      <LayoutPicker
        value={options}
        onChange={update}
        month={month}
        title={report.title}
        color={
          options.extras?.branding ? data.workspaces.find((c) => c.id === report.workspaceId)?.colors?.[0] : undefined
        }
        image={image?.src}
      />
      {options.extras?.compare && comparisons.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          Compare results with
          <Choice
            label="Comparison month"
            value={baseline}
            options={comparisons}
            onChange={(value) => {
              const to = periodStart(report.period),
                from = periodStart(value)

              update({
                ...options,
                comparisonMonths: (to.getFullYear() - from.getFullYear()) * 12 + to.getMonth() - from.getMonth()
              })
            }}
          />
        </div>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          Couldn’t save these options. Try again.
        </p>
      )}
      <footer className="mt-auto flex flex-wrap justify-between gap-3 border-t pt-6 -mx-8 px-8">
        <Button variant="outline" className="relative sm:w-[105px] pl-8" disabled={saving} onClick={() => go(parent)}>
          <ChevronLeft className="absolute left-3" />
          Back
        </Button>
        <Button disabled={saving || !validLayout(options)} className="relative sm:w-[190px] pl-8" onClick={preview}>
          <Eye className="absolute left-3" />
          {saving ? "Saving…" : "Preview report"}
        </Button>
      </footer>
    </>
  )
}
