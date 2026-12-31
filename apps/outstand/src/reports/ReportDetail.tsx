import { Button } from "@buildkitgg/shadcn/button"
import { Label } from "@buildkitgg/shadcn/label"
import { Switch } from "@buildkitgg/shadcn/switch"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { Eye, Save, Sparkles, RefreshCw, Send } from "lucide-react"
import { useRef, useState } from "react"
import { refreshReport, updateReport } from "../application/reportDrafts"
import { canManage } from "../domain/identity"
import { reportSetting } from "../domain/reportSettings"
import { Disclosure } from "../ui/Disclosure"
import { Field } from "../ui/Field"
import { ReportPosts, useReportPosts } from "./ReportPosts"
import { reportRoute } from "./reportRoute"
import { useReportContext } from "./useReportContext"

type Action = "save" | "refresh" | "share"

export function ReportDetail() {
  const {
    report,
    queries: { reportMetrics },
    go,
    change,
    nameOf,
    data,
    account,
    flush
  } = useReportContext()

  const [body, set] = useState(report.body)
  const [title, rename] = useState(report.title)
  const [steps, write] = useState(data.preferences[reportSetting(report.id, "nextSteps")] || "")
  const [notes, include] = useState(data.preferences[reportSetting(report.id, "deliveryNotes")] !== "off")
  const [suggested, suggest] = useState(false)
  const [previous, remember] = useState<string>()
  const suggestionButton = useRef<HTMLButtonElement>(null)
  const commentary = useRef<HTMLTextAreaElement>(null)
  const [pending, setPending] = useState<Action>()
  const [error, setError] = useState("")
  const saving = !!pending
  const invalidTitle = !title.trim() || title.trim().length > 150
  const ranked = useReportPosts()
  const cover = ranked.find((r) => r.media)?.media
  const readOnly = !!report.sentAt
  const month = report.period.split(" ")[0]
  const best = ranked[0]

  const suggestion = best
    ? "“" +
      best.title +
      "” had the highest reach in " +
      month +
      " at " +
      best.reach.toLocaleString() +
      "." +
      (ranked[1] ? " “" + ranked[1].title + "” came next at " + ranked[1].reach.toLocaleString() + "." : "")
    : ""

  function resultStatus() {
    if (report.snapshot?.capturedAt) {
      return "Results saved " + new Date(report.snapshot.capturedAt).toLocaleString()
    }

    if (report.snapshot) {
      return "Saved results"
    }

    return ranked.length ? "Results will be saved with this draft." : "No measurements this month."
  }

  async function save(action: Action) {
    const refresh = action === "refresh"

    if (readOnly || saving || (!refresh && invalidTitle)) {
      return
    }

    setPending(action)
    setError("")
    const failure = refresh ? "Couldn’t refresh the results. Try again." : "Couldn’t save your report. Try again."

    try {
      const updated = refresh
        ? change((w) => refreshReport(w, report.id, new Date()), "Updated report results")
        : change((w) => updateReport(w, report.id, { title, body, steps, notes }, new Date()))

      if (!updated || !(await flush())) {
        setError(failure)
      } else if (!refresh) {
        go(action === "share" ? "09.12" : reportRoute(data, report.id))
      }
    } catch {
      setError(failure)
    } finally {
      setPending(undefined)
    }
  }

  return (
    <>
      <header className="flex flex-wrap gap-4 items-start min-h-[77px]">
        <div className="grow space-y-2">
          <h1>{month} in review</h1>
          <p className="text-muted-foreground">{nameOf(report.workspaceId)}</p>
        </div>
        <Button
          variant="outline"
          className="relative min-w-[178px] pl-8 font-semibold"
          disabled={invalidTitle || saving}
          onClick={() => (readOnly ? go(reportRoute(data, report.id)) : save("save"))}
        >
          <Eye className="absolute left-3" />
          {pending === "save" ? "Saving…" : "Preview report"}
        </Button>
        {!readOnly && canManage(account.session) && (
          <Button
            className="relative min-w-[184px] pl-8 font-semibold"
            disabled={invalidTitle || saving}
            onClick={() => save("share")}
          >
            <Send className="absolute left-3" />
            {pending === "share" ? "Saving…" : "Share report"}
          </Button>
        )}
      </header>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <div className="grid items-start lg:grid-cols-[minmax(0,1.26fr)_minmax(0,1fr)] gap-8">
        <section className="rounded-2xl border p-[21px] max-sm:p-4 min-w-0 min-h-[686px]">
          <div className="flex flex-wrap items-start gap-2 justify-between">
            <h2 className="text-xl">Your summary</h2>
            {!readOnly && (
              <Button
                ref={suggestionButton}
                variant="secondary"
                className="relative min-w-[178px] pl-8 font-semibold"
                disabled={!best || saving}
                aria-expanded={suggested}
                onClick={() => suggest(!suggested)}
              >
                <Sparkles className="absolute left-3" />
                Suggest a draft
              </Button>
            )}
          </div>
          <Disclosure open={suggested}>
            <section aria-label="Suggested summary" className="rounded-lg p-4 mt-4 space-y-3 bg-muted">
              <output className="wrap-anywhere">{suggestion}</output>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    suggest(false)
                    suggestionButton.current?.focus()
                  }}
                >
                  Dismiss
                </Button>
                <Button
                  onClick={() => {
                    remember(body)
                    set(suggestion)
                    suggest(false)
                    commentary.current?.focus()
                  }}
                >
                  Use this summary
                </Button>
              </div>
            </section>
          </Disclosure>
          <Textarea
            ref={commentary}
            aria-label="Commentary"
            className="mt-7 min-h-[153px] p-4 rounded-2xl md:text-base leading-[22px] resize-none"
            maxLength={60000}
            readOnly={readOnly}
            value={body}
            onChange={(e) => {
              remember(undefined)
              set(e.target.value)
            }}
          />
          {previous !== undefined && (
            <Button
              variant="link"
              size="sm"
              className="mt-1"
              onClick={() => {
                set(previous)
                remember(undefined)
                commentary.current?.focus()
              }}
            >
              Undo summary change
            </Button>
          )}
          <Label className="grid gap-7 mt-9 text-lg font-semibold">
            Next steps
            <Textarea
              className="min-h-[156px] p-4 rounded-2xl md:text-base leading-[22px] font-normal resize-none"
              readOnly={readOnly}
              maxLength={60000}
              value={steps}
              onChange={(e) => write(e.target.value)}
            />
          </Label>
          <Label className="flex justify-between mt-12 text-[15px] font-semibold">
            <span className="grid gap-1">
              Show delivery notes
              <small className="font-normal text-[13px]">Include the breakdown of published formats.</small>
            </span>
            <Switch checked={notes} disabled={readOnly} onCheckedChange={include} />
          </Label>
          <div className="mt-12 flex flex-wrap items-center justify-between gap-4">
            <small>{readOnly ? "This report was delivered." : "Copies go to the test inbox only."}</small>
            {!readOnly && (
              <Button variant="outline" disabled={invalidTitle || saving} onClick={() => save("save")}>
                <Save />
                {pending === "save" ? "Saving…" : "Save report"}
              </Button>
            )}
          </div>
        </section>
        <aside className="flex flex-col min-w-0 gap-4">
          {cover && (
            <img
              alt={cover.alt}
              src={cover.src}
              className="w-full rounded-lg aspect-[491/268] object-cover object-center mb-8"
            />
          )}
          <ReportPosts rows={ranked} />
          {readOnly ? <p>{title}</p> : <Field label="Report title" value={title} onChange={rename} />}
          {invalidTitle && (
            <small role="alert" className="text-destructive">
              {title.trim() ? "Use up to 150 characters for the title." : "Enter a report title."}
            </small>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <output className="text-sm text-muted-foreground">{resultStatus()}</output>
            {!readOnly && (
              <Button
                variant="outline"
                size="sm"
                disabled={saving || !reportMetrics.length}
                onClick={() => save("refresh")}
              >
                <RefreshCw className={pending === "refresh" ? "motion-safe:animate-spin" : ""} />
                {pending === "refresh" ? "Refreshing…" : "Refresh results"}
              </Button>
            )}
          </div>
        </aside>
      </div>
    </>
  )
}
