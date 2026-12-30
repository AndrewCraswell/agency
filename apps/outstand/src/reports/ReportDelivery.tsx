import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { Switch } from "@buildkitgg/shadcn/switch"
import { Mail } from "lucide-react"
import { useState } from "react"
import { configureDelivery } from "../application/reportDrafts"
import { competingSchedule, deliverySchedules } from "../application/reportRecurrence"
import { canManage } from "../domain/identity"
import { reportRecipients } from "../domain/reportRecipients"
import { reportSetting, enabled } from "../domain/reportSettings"
import { LinkAccess } from "./LinkAccess"
import { TestReport } from "./TestReport"
import { useReportContext } from "./useReportContext"

type ReportDeliveryProps = { parent: string }

export function ReportDelivery({ parent }: ReportDeliveryProps) {
  const { report, data, account, change, go, flush } = useReportContext()

  const [date, setDate] = useState(report.delivery ?? "")
  const [recipient, setRecipient] = useState(report.recipient ?? "")
  const [pdf, setPdf] = useState(enabled(data, report.id, "attachPdf"))
  const [review, setReview] = useState(enabled(data, report.id, "reviewDelivery"))
  const recurrence = data.preferences[reportSetting(report.id, "repeat")]
  const paused = recurrence === "paused"
  const [repeat, setRepeat] = useState(paused || recurrence === "on")

  const [schedule, setSchedule] = useState(
    data.preferences[reportSetting(report.id, "schedule")] || deliverySchedules[0]
  )

  const [copies, record] = useState(0)
  const [saving, pending] = useState(false)
  const [failed, fail] = useState(false)
  const emails = reportRecipients(recipient)

  let issue = ""

  const competing = paused ? undefined : competingSchedule(data, report)

  if (repeat && competing) {
    issue = "Pause the monthly schedule for “" + competing.title + "” before starting another."
  } else if (!emails) {
    issue = "Enter up to 10 email addresses, separated by commas."
  } else if (!review && !emails.length) {
    issue = "Add a recipient for automatic delivery."
  } else if (!review && !repeat && !date) {
    issue = "Choose a delivery date."
  }

  if (!canManage(account.session)) {
    return <p>Ask an admin to share this report or manage delivery.</p>
  }

  if (report.sentAt) {
    return (
      <>
        <LinkAccess key={report.id} />
        <Button variant="outline" onClick={() => go("09.15", { report: report.id })}>
          View delivery details
        </Button>
      </>
    )
  }

  async function save() {
    if (saving) {
      return
    }

    pending(true)
    fail(false)

    try {
      const updated = change(
        (w) => configureDelivery(w, report.id, { recipient, date, pdf, review, repeat, schedule }),
        "Saved delivery preferences"
      )

      if (updated && (await flush())) {
        go("09.15", { report: report.id })
      } else {
        fail(true)
      }
    } catch {
      fail(true)
    } finally {
      pending(false)
    }
  }

  return (
    <form
      className="flex min-w-0 flex-1 flex-col gap-5 pt-3"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <Label className="grid gap-2">
        Send to
        <span className="relative">
          <Input
            type="email"
            multiple
            aria-invalid={!emails}
            aria-describedby="recipient-hint"
            maxLength={2560}
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            placeholder="name@example.com"
            className="h-10 pr-10"
          />
          <Mail className="absolute right-3 top-3 size-4 text-muted-foreground" />
        </span>
        <small id="recipient-hint" className="text-muted-foreground font-normal">
          Separate addresses with commas for individual copies.
        </small>
      </Label>
      <Label className="flex items-start justify-between border-b pb-8 [@media(max-height:850px)]:pb-5 mt-2">
        <span className="grid gap-2 text-[15px]">
          Attach a PDF<small className="text-[13px] font-normal">Include the printable report.</small>
        </span>
        <Switch checked={pdf} onCheckedChange={setPdf} />
      </Label>
      <Label className="flex items-start justify-between">
        <span className="grid gap-2 text-[15px]">
          Repeat monthly
          <small className="text-[13px] font-normal">
            {paused && repeat
              ? "Paused. Resume from Schedules when you’re ready."
              : "Prepare a new report for the previous month."}
          </small>
        </span>
        <Switch checked={repeat} onCheckedChange={setRepeat} />
      </Label>
      <Label className="grid min-w-0 gap-2 mt-3 [&_[data-slot=native-select-wrapper]]:w-full [&_select]:h-10 [&_select]:w-full">
        Delivery
        {repeat ? (
          <NativeSelect
            aria-label="Monthly schedule"
            value={schedule}
            className="h-10"
            onChange={(e) => setSchedule(e.target.value)}
          >
            {deliverySchedules.map((option) => (
              <NativeSelectOption key={option}>{option}</NativeSelectOption>
            ))}
          </NativeSelect>
        ) : (
          <Input className="h-10" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        )}
      </Label>
      <Label className="items-start gap-3 border-b pb-8 [@media(max-height:850px)]:pb-5">
        <Checkbox checked={review} onCheckedChange={setReview} />
        <span className="grid gap-3">
          Ask me to review before sending
          <small>{review ? "The report will stay in drafts." : "Scheduled reports go to the test inbox only."}</small>
        </span>
      </Label>
      {emails?.length ? (
        <TestReport
          onCreated={() => record((count) => count + 1)}
          key={recipient + pdf}
          recipient={recipient}
          pdf={pdf}
          disabled={saving}
        />
      ) : null}
      <div>
        <LinkAccess copies={copies} key={report.id} recipient={emails?.length === 1 ? emails[0] : undefined} />
      </div>
      {failed && (
        <p role="alert" className="text-destructive">
          Couldn’t save delivery preferences. Try again.
        </p>
      )}
      {issue && (
        <p role="alert" className="text-sm text-destructive">
          {issue}
        </p>
      )}
      <footer className="mt-auto border-t -mx-7 px-7 pt-5 flex flex-wrap gap-3 justify-end max-sm:[&_button]:grow">
        <Button type="button" variant="outline" onClick={() => go(parent)}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving || !!issue}>
          {saving ? "Saving…" : "Save delivery preferences"}
        </Button>
      </footer>
    </form>
  )
}
