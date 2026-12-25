import { Button } from "@buildkitgg/shadcn/button"
import { Label } from "@buildkitgg/shadcn/label"
import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { RadioGroup, RadioGroupItem } from "@buildkitgg/shadcn/radio-group"
import { useState } from "react"
import { createPortal } from "react-dom"
import { useOrganization } from "../context"
import { metricsCsv, totals } from "../domain/reports"
import { measurementPeriod } from "../domain/reportSnapshot"
import { download } from "../print"
import { dateRange } from "./performance"

type ExportReportProps = { parent: string }

export function ExportReport({ parent }: ExportReportProps) {
  const { queries, nameOf, data, go, draft } = useOrganization()
  const [channel, select] = useState(parent === "09.05" ? "Instagram" : (queries.channel ?? ""))
  const [format, setFormat] = useState("CSV")
  const [document, setDocument] = useState<Document | null>(null)
  const detail = parent === "09.04" || parent === "09.16"

  const { selected, metrics: period } = measurementPeriod(
    queries.posts,
    queries.metrics,
    data.preferences.analyticsMonth
  )

  const scoped = detail ? period.filter((m) => m.post === draft.id) : period
  const options = [...new Set(scoped.map((m) => m.channel))]
  const metrics = scoped.filter((m) => !channel || channel === m.channel)
  const summary = totals(metrics)

  const owner = data.selected ? nameOf(data.selected) : "All workspaces"
  const title = (detail ? draft.title : owner) + ", " + (selected ? dateRange(selected) : "All dates")

  const names = new Map(queries.posts.map((p) => [p.id, p.title]))

  function onExport() {
    if (format === "CSV") {
      download("results.csv", metricsCsv(metrics), "text/csv")
    } else {
      document?.defaultView?.print()
    }
  }

  return (
    <>
      <p className="text-muted-foreground">{title}</p>
      <RadioGroup aria-label="Export format" value={format} onValueChange={setFormat} className="gap-[51px] mt-[38px]">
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
      <div className="flex gap-3 justify-end border-t mt-auto pt-[18px]">
        <Button className="w-[86px] text-[13px]" variant="outline" onClick={() => go(parent)}>
          Cancel
        </Button>
        <Button
          className="w-40 text-[13px]"
          disabled={!metrics.length || (format === "PDF" && !document)}
          onClick={onExport}
        >
          Export
        </Button>
      </div>
      {format === "PDF" && (
        <iframe
          className="sr-only"
          title="Printable results"
          tabIndex={-1}
          aria-hidden
          srcDoc="<!doctype html><title>Outstand results</title><body></body>"
          onLoad={(event) => setDocument(event.currentTarget.contentDocument)}
        />
      )}
      {format === "PDF" &&
        document &&
        createPortal(
          <article>
            <style>
              {
                "body{font:12px system-ui;color:#182522}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:9px;border-bottom:1px solid #c6d6d0}tr{break-inside:avoid}"
              }
            </style>
            <h1>{title}</h1>
            <p>
              {channel || "All accounts"} / {summary.reach.toLocaleString()} reach /{" "}
              {summary.engagements.toLocaleString()} engagements / {summary.clicks.toLocaleString()} clicks
            </p>
            <table>
              <thead>
                <tr>
                  {["Workspace", "Post", "Account", "Reach", "Engagements", "Clicks"].map((label) => (
                    <th key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {metrics.map((m) => (
                  <tr key={m.id}>
                    <td>{nameOf(m.workspaceId)}</td>
                    <td>{names.get(m.post)}</td>
                    <td>{m.channel}</td>
                    <td>{m.reach.toLocaleString()}</td>
                    <td>{m.engagements.toLocaleString()}</td>
                    <td>{m.clicks.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </article>,
          document.body
        )}
    </>
  )
}
