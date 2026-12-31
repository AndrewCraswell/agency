import { z } from "zod"
import type { Organization } from "./model"
import { clientCopySchema, type ClientCopy } from "./reportCopySchema.ts"
import { comparison, previousMonthLabel } from "./reports.ts"
import { enabled, measureLabel, reportSetting, sectionsFor } from "./reportSettings.ts"
import { captureResults, reportDelivery, comparisonPeriod } from "./reportSnapshot.ts"

export { clientCopySchema, type ClientCopy } from "./reportCopySchema.ts"

export const linkState = z.object({
  url: z.string().optional(),
  expires: z.number().optional(),
  restrictedTo: z.email().optional(),
  history: z.array(z.object({ action: z.string(), time: z.number() }))
})

export type LinkState = z.infer<typeof linkState>

type Report = Organization["reports"][number]

type Results = Pick<NonNullable<Report["snapshot"]>, "reach" | "engagements" | "clicks" | "followers">

function format(value: number) {
  return value.toLocaleString("en-US")
}

// Construct an allowlist for all client-facing outputs. Never serialize an organization report or its preferences.
export function clientCopy(data: Organization, report: Report): ClientCopy {
  return freezeReport(data, report).copy
}

export const frozenReport = z.object({
  copy: clientCopySchema,
  measurements: z.array(
    z.object({ name: z.string(), value: z.number().nullable(), coverage: z.enum(["unknown", "partial", "complete"]) })
  )
})

export type FrozenReport = z.infer<typeof frozenReport>

export function targetLabel(data: Pick<Organization, "preferences">, id: string, measure: string) {
  const goal = data.preferences[reportSetting(id, "goal")] || "Clicks"
  const target = Number(data.preferences[reportSetting(id, "target")])

  if (
    measure === goal &&
    data.preferences[reportSetting(id, "layout")] === "Editorial" &&
    Number.isSafeInteger(target) &&
    target > 0
  ) {
    return "Target of " + format(target)
  }
}

export function freezeReport(data: Organization, report: Report): FrozenReport {
  const workspace = data.workspaces.find((c) => c.id === report.workspaceId)

  const summary =
    report.snapshot ??
    (!report.sentAt
      ? captureResults(
          data,
          report.workspaceId,
          report.period,
          new Date().toISOString(),
          comparisonPeriod(report.period, data.preferences[reportSetting(report.id, "comparisonMonths")])
        )
      : undefined)

  const delivery = reportDelivery(data, report)
  const include = (key: string) => enabled(data, report.id, key)
  const names = sectionsFor(report)
  const groups: ClientCopy["groups"] = []

  const values = (r: Results) => ({
    Reach: r.reach,
    Engagements: r.engagements,
    Clicks: r.clicks,
    Followers: r.followers
  })

  const before = summary?.previous && include("compare") ? values(summary.previous) : undefined

  const metrics = summary
    ? names.map((name) => {
        const current = values(summary)[name]
        const target = targetLabel(data, report.id, name)

        const trend = before
          ? comparison(current, before[name]) + " vs. " + (summary.priorPeriod ?? previousMonthLabel(report.period))
          : undefined

        return {
          label: measureLabel(name),
          value: format(current),
          detail: [target, trend].filter(Boolean).join(". ") || undefined
        }
      })
    : []

  if (delivery && include("deliveryNotes")) {
    groups.push({
      title: "Delivery against target",
      rows: [
        { label: "Posts published", value: format(delivery.published) + " of " + format(delivery.planned) },
        ...delivery.rows.map((r) => ({
          label: r.name,
          value: format(r.published) + " of " + format(r.goal),
          detail: r.pending ? format(r.pending) + " in review" : undefined
        }))
      ]
    })
  }

  if (summary?.channels?.length && include("channels")) {
    groups.push({
      title: "Results by channel",
      rows: summary.channels.map((r) => ({
        label: r.name,
        value: names.map((n) => measureLabel(n) + " " + format(values(r)[n])).join(" / ")
      }))
    })
  }

  if (summary?.topPosts.length && include("topPosts") && names.includes("Reach")) {
    groups.push({
      title: "Best posts by reach",
      rows: summary.topPosts.map((r) => ({ label: r.title, value: format(r.reach), detail: r.format }))
    })
  }

  if (summary?.boost && include("boost")) {
    const split = summary.paid
    const earlier = include("compare") ? summary.previous?.paid : undefined

    const change = (value: number, previous?: number) =>
      previous === undefined ? undefined : comparison(value, previous) + " vs. " + summary.priorPeriod

    const breakdown: ClientCopy["metrics"] = []

    if (names.includes("Reach")) {
      if (split?.organicReach !== undefined) {
        breakdown.push({
          label: "Organic reach",
          value: format(split.organicReach),
          detail: change(split.organicReach, earlier?.organicReach)
        })
      }

      breakdown.push({
        label: "Paid reach",
        value: format(summary.boost.reach),
        detail: change(summary.boost.reach, earlier?.reach)
      })
    }

    if (names.includes("Clicks") && split?.clicks !== undefined) {
      breakdown.push({
        label: "Paid link clicks",
        value: format(split.clicks),
        detail: change(split.clicks, earlier?.clicks)
      })
    }

    groups.push({
      title: "Boost spend",
      rows: [
        {
          label: summary.boost.title,
          detail: change(summary.boost.spendUsd, earlier?.spendUsd),
          value: summary.boost.spendUsd.toLocaleString("en-US", { style: "currency", currency: "USD" })
        },
        ...breakdown
      ]
    })
  }

  const coverage = summary?.dailyReach.some((v) => v === null) ? "partial" : "complete"

  const measurements = names.map(
    (name) =>
      ({
        name: measureLabel(name),
        value: summary ? values(summary)[name] : null,
        coverage: summary ? coverage : "unknown"
      }) as const
  )

  return {
    measurements,
    copy: {
      organizationName: data.name,
      accent: include("branding") ? workspace?.colors?.[0] : undefined,
      editorial: data.preferences[reportSetting(report.id, "layout")] === "Editorial",
      workspaceName: workspace?.name ?? "",
      period: report.period,
      title: report.title,
      body: report.body,
      metrics,
      groups,
      next: include("showNext") ? (data.preferences[reportSetting(report.id, "nextSteps")] ?? "") : ""
    }
  }
}
