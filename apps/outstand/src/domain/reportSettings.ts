import type { Organization } from "./model"
import { monthLabel } from "./reports.ts"

export const measures = ["Reach", "Engagements", "Clicks", "Followers"] as const

export function reportPosts(
  posts: Organization["posts"],
  report: Pick<Organization["reports"][number], "workspaceId" | "period">
) {
  return posts.filter(
    (p) =>
      p.workspaceId === report.workspaceId &&
      p.date &&
      p.status !== "Draft" &&
      monthLabel(new Date(p.date)) === report.period
  )
}

export function sectionsFor(report: Organization["reports"][number]) {
  const rows = measures.filter((name) => report.sections.includes(name))

  return rows.length ? rows : measures
}

export function reportSetting(report: string, key: string) {
  return key + "-" + report
}

export function measureLabel(label: string) {
  if (label === "Clicks") {
    return "Link clicks"
  }

  return label === "Reach" ? "Combined reach" : label
}

export function enabled(data: Pick<Organization, "preferences">, id: string, key: string) {
  return data.preferences[reportSetting(id, key)] !== "off"
}

export const reportParts = [
  ["deliveryNotes", "Delivery against target"],
  ["channels", "Results by channel"],
  ["topPosts", "Best posts"],
  ["boost", "Boost spend"],
  ["showNext", "Next steps"]
] as const

export const reportExtras = [
  ["channels", "Results by channel"],
  ["topPosts", "Best posts by reach"],
  ["compare", "Compare with previous month"],
  ["showNext", "Next steps"],
  ["branding", "Client colors"]
] as const

export type ReportLayout = {
  comparisonMonths?: number
  extras?: Partial<Record<(typeof reportExtras)[number][0], boolean>>
  layout: string
  target: string
  goal: string
  sections: readonly string[]
  deliveryNotes: boolean
  boost: boolean
}

export function validLayout(value: ReportLayout) {
  return (
    (value.comparisonMonths === undefined ||
      (Number.isInteger(value.comparisonMonths) && value.comparisonMonths > 0 && value.comparisonMonths <= 120)) &&
    !!value.sections.length &&
    (!value.target ||
      (/^\d+$/.test(value.target) && Number.isSafeInteger(Number(value.target)) && Number(value.target) > 0))
  )
}

export function saveLayout(w: Organization, id: string, options: ReportLayout) {
  const item = w.reports.find((r) => r.id === id)

  if (!item || item.sentAt || !validLayout(options)) {
    return false
  }

  item.sections = [...options.sections]
  const { layout, target, goal, deliveryNotes, boost } = options

  for (const [name, value] of Object.entries({
    ...Object.fromEntries(Object.entries(options.extras ?? {}).map(([k, v]) => [k, v ? "on" : "off"])),
    comparisonMonths: String(options.comparisonMonths ?? 1),
    layout,
    target,
    goal,
    deliveryNotes: deliveryNotes ? "on" : "off",
    boost: boost ? "on" : "off"
  })) {
    w.preferences[reportSetting(id, name)] = value
  }

  return true
}
