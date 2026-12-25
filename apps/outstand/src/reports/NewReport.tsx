import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Label } from "@buildkitgg/shadcn/label"
import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { SlidersHorizontal, ChevronLeft } from "lucide-react"
import { useState } from "react"
import { createReport } from "../application/reportDrafts"
import { useOrganization } from "../context"
import { monthLabel } from "../domain/reports"
import { measures, reportParts, validLayout, type ReportLayout } from "../domain/reportSettings"
import { captureResults } from "../domain/reportSnapshot"
import { LayoutPicker } from "./LayoutPicker"

type NewReportProps = { parent: string }

export function NewReport({ parent }: NewReportProps) {
  const { workspaces, draft, change, go, now, data, flush } = useOrganization()
  const [workspaceId, pick] = useState(data.selected || draft.workspaceId || workspaces[0]?.id || "")
  const [period, setPeriod] = useState(monthLabel(now))
  const [advanced, configure] = useState(false)

  const [options, update] = useState<ReportLayout>({
    layout: "Visual",
    target: "",
    goal: "Clicks",
    sections: [...measures],
    deliveryNotes: true,
    boost: true
  })

  const [parts, setParts] = useState({ channels: true, topPosts: true, showNext: true, branding: true, compare: true })
  const [saving, setSaving] = useState(false)
  const month = period.split(" ")[0]
  const title = month + " in review"
  const snapshot = captureResults(data, workspaceId, period, now.toISOString())
  const cover = snapshot?.topPosts.find((p) => p.asset)?.asset
  const workspace = workspaces.find((c) => c.id === workspaceId)

  async function create() {
    if (!workspace || saving || !validLayout(options)) {
      return
    }

    setSaving(true)

    try {
      const created = change(
        (w) =>
          createReport(w, { workspaceId, title, period, options, parts }, new Date()) && w.preferences.selectedReport,
        "Created report"
      )

      if (created && (await flush())) {
        go("09.09", { report: created })
      }
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      {advanced ? (
        <LayoutPicker
          value={options}
          onChange={update}
          month={month}
          title={title}
          color={workspace?.colors?.[0]}
          image={data.media.find((m) => m.id === cover)?.src}
        />
      ) : (
        <div className="grid gap-7 [&_[data-slot=native-select-wrapper]]:w-full [&_select]:h-10 [&_select]:w-full">
          <Label className="grid gap-2">
            Workspace
            <NativeSelect value={workspaceId} onChange={(e) => pick(e.target.value)}>
              {workspaces.map((c) => (
                <NativeSelectOption key={c.id} value={c.id}>
                  {c.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Label>
          <Label className="grid gap-2">
            Reporting period
            <NativeSelect aria-label="Posts published in" value={period} onChange={(e) => setPeriod(e.target.value)}>
              {Array.from({ length: 12 }, (_, i) => new Date(now.getFullYear(), now.getMonth() - i, 1)).map((date) => (
                <NativeSelectOption key={monthLabel(date)} value={monthLabel(date)}>
                  {date.toLocaleDateString("en-US", { month: "long" })} 1–
                  {new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate()}, {date.getFullYear()}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Label>
          <Label className="grid gap-2">
            Compare with
            <NativeSelect
              value={parts.compare ? "prior" : "none"}
              onChange={(e) => setParts({ ...parts, compare: e.target.value === "prior" })}
            >
              <NativeSelectOption value="prior">Previous month</NativeSelectOption>
              <NativeSelectOption value="none">No comparison</NativeSelectOption>
            </NativeSelect>
          </Label>
          <Label className="grid gap-2">
            Branding
            <NativeSelect
              value={parts.branding ? "client" : "plain"}
              onChange={(e) => setParts({ ...parts, branding: e.target.value === "client" })}
            >
              <NativeSelectOption value="client">Client logo and colors</NativeSelectOption>
              <NativeSelectOption value="plain">No logo or brand colors</NativeSelectOption>
            </NativeSelect>
          </Label>
          <output className="text-muted-foreground text-xs">
            {snapshot
              ? "Combined reach of " + snapshot.reach.toLocaleString()
              : "No measurements for this month. You can add results later."}
          </output>
          <fieldset className="grid gap-[27px]">
            <legend className="text-[11px] uppercase tracking-widest font-semibold text-muted-foreground mb-6">
              Include in report
            </legend>
            {reportParts.map(([key, label]) => (
              <Label key={key} className="font-normal text-[15px] gap-3">
                <Checkbox
                  checked={key === "deliveryNotes" || key === "boost" ? options[key] : parts[key]}
                  onCheckedChange={(v) => {
                    if (key === "deliveryNotes" || key === "boost") {
                      update({ ...options, [key]: v })
                    } else {
                      setParts({ ...parts, [key]: v })
                    }
                  }}
                />
                {label}
              </Label>
            ))}
          </fieldset>
          <Button variant="outline" onClick={() => configure(true)}>
            <SlidersHorizontal /> Layout, goals and measures
          </Button>
        </div>
      )}
      <footer className="mt-auto -mx-7 flex justify-end gap-3 px-7 pt-5 border-t">
        <Button variant="outline" onClick={() => (advanced ? configure(false) : go(parent))}>
          {advanced ? (
            <>
              <ChevronLeft />
              Back
            </>
          ) : (
            "Cancel"
          )}
        </Button>
        <Button className="min-w-40" disabled={saving || !workspace || !validLayout(options)} onClick={create}>
          Create draft
        </Button>
      </footer>
    </>
  )
}
