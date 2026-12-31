import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Label } from "@buildkitgg/shadcn/label"
import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { SlidersHorizontal, ChevronLeft } from "lucide-react"
import { useRef, useState } from "react"
import { createReport } from "../application/reportDrafts"
import { useOrganization } from "../context"
import { monthLabel, periodStart, totals } from "../domain/reports"
import { measures, reportParts, validLayout, type ReportLayout } from "../domain/reportSettings"
import { measurementPeriod, topPosts } from "../domain/reportSnapshot"
import { LayoutPicker } from "./LayoutPicker"
import { dateRange } from "./performance"

type NewReportProps = { parent: string }

export function NewReport({ parent }: NewReportProps) {
  const { queries, workspaces, draft, change, go, now, data, flush, retrySave, conflicted } = useOrganization()
  const [workspaceId, pick] = useState(data.selected || draft.workspaceId || workspaces[0]?.id || "")
  const [period, setPeriod] = useState(monthLabel(now))
  const [advanced, configure] = useState(false)
  const [unsaved, retain] = useState("")
  const [error, fail] = useState("")
  const more = useRef<HTMLButtonElement>(null)
  const optionsGroup = useRef<HTMLFieldSetElement>(null)

  function openLayout(open: boolean) {
    configure(open)
    requestAnimationFrame(() => {
      const target = (open ? optionsGroup : more).current
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: open ? "start" : "nearest" })
    })
  }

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
  const { metrics, months } = measurementPeriod(queries.posts, queries.results(workspaceId), period)

  const periods = new Set([
    ...Array.from({ length: 12 }, (_, i) => monthLabel(new Date(now.getFullYear(), now.getMonth() - i, 1))),
    ...months,
    period
  ])

  const cover = advanced ? topPosts(queries.posts, metrics).find((p) => p.asset)?.asset : undefined
  const workspace = workspaces.find((c) => c.id === workspaceId)

  async function create() {
    if (!workspace || saving || !validLayout(options)) {
      return
    }

    setSaving(true)

    fail("")
    let pendingDraft = unsaved

    const saveFailed = () => {
      retain(pendingDraft)
      fail("Couldn’t save the draft. Check your connection and try again.")
    }

    try {
      if (!pendingDraft) {
        const created = change(
          (w) =>
            createReport(w, { workspaceId, title, period, options, parts }, new Date()) && w.preferences.selectedReport,
          "Created report"
        )

        if (!created) {
          fail("Couldn’t create a draft for this workspace. Check your settings and try again.")

          return
        }

        pendingDraft = created
      }

      const saved = await (unsaved ? retrySave() : flush())

      if (saved) {
        go("09.09", { report: pendingDraft })
      } else {
        saveFailed()
      }
    } catch {
      saveFailed()
    } finally {
      setSaving(false)
    }
  }

  const label = unsaved ? "Retry save" : "Create draft"

  return (
    <>
      {unsaved && (
        <h2>
          {workspace?.name} / {period}
        </h2>
      )}
      {!unsaved && advanced && (
        <fieldset
          data-motion="panel"
          ref={optionsGroup}
          aria-label="Layout, goals and measures"
          tabIndex={-1}
          className="motion-safe:animate-reveal outline-none"
        >
          <LayoutPicker
            value={options}
            onChange={update}
            month={month}
            title={title}
            color={parts.branding ? workspace?.colors?.[0] : undefined}
            image={data.media.find((m) => m.workspaceId === workspaceId && m.id === cover)?.src}
          />
        </fieldset>
      )}
      {!unsaved && !advanced && (
        <div
          data-motion="reveal"
          className="grid min-w-0 gap-7 [@media(max-height:850px)]:gap-4 [&_[data-slot=native-select-wrapper]]:w-full [&_select]:h-10 [&_select]:w-full"
        >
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
              {[...periods]
                .sort((a, b) => periodStart(b).getTime() - periodStart(a).getTime())
                .map((option) => (
                  <NativeSelectOption key={option} value={option}>
                    {dateRange(option)}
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
            {metrics.length > 0
              ? "Combined reach of " + totals(metrics).reach.toLocaleString()
              : "No measurements for this month. You can add results later."}
          </output>
          <fieldset className="grid gap-[27px] [@media(max-height:850px)]:gap-4">
            <legend className="text-[11px] uppercase tracking-widest font-semibold text-muted-foreground mb-6">
              Include in report
            </legend>
            {reportParts.map(([key, label]) => (
              <Label key={key} className="font-normal text-[15px] gap-3">
                <Checkbox
                  disabled={key === "topPosts" && !options.sections.includes("Reach")}
                  checked={
                    key === "deliveryNotes" || key === "boost"
                      ? options[key]
                      : parts[key] && (key !== "topPosts" || options.sections.includes("Reach"))
                  }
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
          <Button ref={more} variant="outline" onClick={() => openLayout(true)}>
            <SlidersHorizontal /> Layout, goals and measures
          </Button>
        </div>
      )}
      {!advanced && !validLayout(options) && (
        <p role="alert" className="text-destructive">
          Check the target in Layout, goals and measures.
        </p>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {conflicted ? "This workspace changed. Close the panel to resolve your changes." : error}
        </p>
      )}
      <footer className="sticky bottom-0 z-10 mt-auto -mx-7 flex flex-wrap justify-end gap-3 px-7 pt-5 pb-7 border-t bg-background">
        <Button
          variant="outline"
          disabled={saving}
          onClick={() => (advanced && !unsaved ? openLayout(false) : go(parent))}
        >
          {advanced && !unsaved ? (
            <>
              <ChevronLeft />
              Back
            </>
          ) : (
            "Cancel"
          )}
        </Button>
        <Button
          className="min-w-40"
          disabled={saving || !workspace || conflicted || !validLayout(options)}
          onClick={create}
        >
          {saving ? "Saving…" : label}
        </Button>
      </footer>
    </>
  )
}
