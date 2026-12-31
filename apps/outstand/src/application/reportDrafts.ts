import type { Organization } from "../domain/model"
import { reportRecipients } from "../domain/reportRecipients.ts"
import { saveLayout, reportSetting, validLayout, type ReportLayout } from "../domain/reportSettings.ts"
import { comparisonPeriod, captureResults } from "../domain/reportSnapshot.ts"
import { competingSchedule, deliverySchedules } from "./reportRecurrence.ts"

type Composition = {
  workspaceId: string
  title: string
  period: string
  options: ReportLayout
  parts: Record<string, boolean>
}

type Delivery = { recipient: string; repeat: boolean; date: string; pdf: boolean; review: boolean; schedule: string }

type ReportText = { title: string; body: string; steps: string; notes: boolean }

function openDraft(w: Organization, id: string) {
  return w.reports.find((r) => r.id === id && !r.sentAt)
}

export function createReport(w: Organization, { workspaceId, title, period, options, parts }: Composition, now: Date) {
  if (!validLayout(options) || !title.trim() || !w.workspaces.some((c) => c.id === workspaceId)) {
    return false
  }

  const id = crypto.randomUUID()
  w.preferences.selectedReport = id

  if (w.selected && w.selected !== workspaceId) {
    w.selected = workspaceId
  }

  w.reports.unshift({
    id,
    workspaceId,
    title,
    body: "",
    period,
    snapshot: captureResults(
      w,
      workspaceId,
      period,
      now.toISOString(),
      comparisonPeriod(period, options.comparisonMonths)
    ),
    recipient: "",
    sections: []
  })
  saveLayout(w, id, options)

  for (const [key, on] of Object.entries(parts)) {
    w.preferences[reportSetting(id, key)] = on ? "on" : "off"
  }

  return true
}

export function refreshReport(w: Organization, id: string, now: Date) {
  const row = openDraft(w, id)

  if (!row) {
    return false
  }

  const snapshot = captureResults(
    w,
    row.workspaceId,
    row.period,
    now.toISOString(),
    comparisonPeriod(row.period, w.preferences[reportSetting(id, "comparisonMonths")])
  )

  if (!snapshot) {
    return false
  }

  row.snapshot = snapshot

  return true
}

export function updateReport(w: Organization, id: string, { title, body, steps, notes }: ReportText, now: Date) {
  const row = openDraft(w, id)

  if (!row || !title.trim()) {
    return false
  }

  Object.assign(row, { title: title.trim(), body })
  row.snapshot ??= captureResults(
    w,
    row.workspaceId,
    row.period,
    now.toISOString(),
    comparisonPeriod(row.period, w.preferences[reportSetting(id, "comparisonMonths")])
  )
  w.preferences[reportSetting(id, "nextSteps")] = steps
  w.preferences[reportSetting(id, "deliveryNotes")] = notes ? "on" : "off"

  return true
}

export function configureDelivery(
  w: Organization,
  id: string,
  { recipient, date, pdf, review, repeat, schedule }: Delivery
) {
  const row = openDraft(w, id)

  if (!row) {
    return false
  }

  const addresses = reportRecipients(recipient)

  if (!addresses || (!review && (!addresses.length || (!repeat && !date)))) {
    return false
  }

  const repeatKey = reportSetting(id, "repeat")
  const paused = w.preferences[repeatKey] === "paused"

  if (repeat && (!deliverySchedules.some((value) => value === schedule) || (!paused && competingSchedule(w, row)))) {
    return false
  }

  w.preferences.selectedReport = id
  row.recipient = addresses.join(", ")
  row.delivery = repeat ? undefined : date || undefined

  for (const [key, value] of Object.entries({ attachPdf: pdf, reviewDelivery: review })) {
    w.preferences[reportSetting(id, key)] = value ? "on" : "off"
  }

  const monthly = paused ? "paused" : "on"
  w.preferences[repeatKey] = repeat ? monthly : "off"
  w.preferences[reportSetting(id, "schedule")] = schedule

  return true
}

export function appendComparison(w: Organization, id: string, comparison: string) {
  const target = openDraft(w, id)

  if (!target) {
    return false
  }

  target.body = [target.body, comparison].filter(Boolean).join("\n\n")
  w.preferences.selectedReport = target.id

  return true
}
