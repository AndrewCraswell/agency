import { Button } from "@buildkitgg/shadcn/button"
import { Label } from "@buildkitgg/shadcn/label"
import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { RadioGroup, RadioGroupItem } from "@buildkitgg/shadcn/radio-group"
import { useState } from "react"
import { useOrganization } from "../context"
import { metricsCsv, totals } from "../domain/reports"
import { measurementPeriod } from "../domain/reportSnapshot"
import { download } from "../print"
import { useReportDownload } from "./DownloadReport"
import { dateRange } from "./performance"

type ExportReportProps = { parent: string }

export function ExportReport({ parent }: ExportReportProps) {
  const { queries, nameOf, data, go, draft } = useOrganization()
  const [channel, select] = useState(parent === "09.05" ? "Instagram" : (queries.channel ?? ""))
  const [format, setFormat] = useState("CSV")
  const detail = parent === "09.04" || parent === "09.16"

  const { selected, metrics: period } = measurementPeriod(
    queries.posts,
    queries.metrics,
    data.preferences.analyticsMonth
  )

  const scoped = detail ? period.filter((m) => m.post === draft.id) : period
  const options = [...new Set(scoped.map((m) => m.channel))]
  const metrics = scoped.filter((m) => !channel || channel === m.channel)
  const owner = data.selected ? nameOf(data.selected) : "All workspaces"
  const range = selected ? dateRange(selected) : "All dates"
  const title = (detail ? draft.title : owner) + ", " + range

  const { pending, error, onDownload } = useReportDownload(() => {
    const summary = totals(metrics)
    const names = new Map(queries.posts.map((p) => [p.id, p.title]))

    return {
      organizationName: data.name,
      workspaceName: owner,
      editorial: false,
      period: range,
      title: detail ? draft.title : "Performance",
      body: channel || "All accounts",
      metrics: [
        { label: "Combined reach", value: summary.reach.toLocaleString() },
        { label: "Engagements", value: summary.engagements.toLocaleString() },
        { label: "Link clicks", value: summary.clicks.toLocaleString() }
      ],
      groups: [
        {
          title: "Results by post and account",
          rows: metrics.map((row) => ({
            label: nameOf(row.workspaceId) + " / " + (names.get(row.post) ?? row.channel),
            value: row.channel + (row.source === "boost" ? " boost" : ""),
            detail: [
              row.reach.toLocaleString() + " reach",
              row.engagements.toLocaleString() + " engagements",
              row.clicks.toLocaleString() + " clicks"
            ].join(", ")
          }))
        }
      ],
      next: ""
    }
  })

  function onExport() {
    if (format === "CSV") {
      download("results.csv", metricsCsv(metrics), "text/csv")
    } else {
      void onDownload()
    }
  }

  return (
    <>
      <p className="text-muted-foreground">{title}</p>
      <RadioGroup
        disabled={pending}
        aria-label="Export format"
        value={format}
        onValueChange={setFormat}
        className="gap-[51px] mt-[38px]"
      >
        <Label className="items-start gap-3">
          <RadioGroupItem value="CSV" className="mt-1" />
          <span className="grid gap-1.5 text-[15px] font-semibold">
            CSV file
            <small className="font-normal text-[13px]">Post and account data for your spreadsheet.</small>
          </span>
        </Label>
        <Label className="items-start gap-3">
          <RadioGroupItem value="PDF" className="mt-1" />
          <span className="grid gap-1.5 text-[15px] font-semibold">
            PDF report
            <small className="font-normal text-[13px]">A snapshot of the current results.</small>
          </span>
        </Label>
      </RadioGroup>
      <NativeSelect
        className="w-full mt-[39px] [&_select]:h-10"
        disabled={pending}
        aria-label="Export channel"
        value={channel}
        onChange={(e) => select(e.target.value)}
      >
        <NativeSelectOption value="">All accounts</NativeSelectOption>
        {options.map((option) => (
          <NativeSelectOption key={option} value={option}>
            {option}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {error && format === "PDF" && (
        <p className="text-destructive" role="alert">
          Couldn’t create the PDF. Try again or export a CSV file.
        </p>
      )}
      {!metrics.length && <output>No results for this selection. Choose another account.</output>}
      <div className="flex gap-3 justify-end border-t mt-auto pt-[18px]">
        <Button disabled={pending} className="w-[86px] text-[13px]" variant="outline" onClick={() => go(parent)}>
          Cancel
        </Button>
        <Button className="w-40 text-[13px]" disabled={pending || !metrics.length} onClick={onExport}>
          {pending ? "Preparing PDF…" : "Export"}
        </Button>
      </div>
    </>
  )
}
