import type { ComponentSummary, ListPart, AccessibilityOverview, ComponentReference } from "./model.ts"
import type { Listed } from "./streamJson.ts"

export const LIBRARY_TABS = [
  { value: "all", label: "All", includes: () => true },
  { value: "review", label: "In review", includes: ({ isInReview }: ComponentSummary) => isInReview },
  { value: "issues", label: "With issues", includes: ({ issueCount }: ComponentSummary) => issueCount > 0 },
  { value: "flaky", label: "Flaky", includes: ({ hasFlakyStory }: ComponentSummary) => hasFlakyStory },
  { value: "no-owner", label: "No owner", includes: ({ owner }: ComponentSummary) => !owner }
] as const

export type LibraryTab = (typeof LIBRARY_TABS)[number]["value"]

export type SortChoice = { column: string; descending: boolean }

export type ComponentRequest = ListPart & SortChoice & { show: string; filter: string; kind?: string | undefined }

export type ComponentPage = { items: readonly ComponentSummary[]; total: number; kinds: readonly string[] }

export type IssueRow = { component: ComponentReference; titles: readonly string[]; issueCount: number }

export type IssuePage = { items: readonly IssueRow[]; total: number }

export type AccessibilitySummary = AccessibilityOverview & {
  componentCount: number
  issueCount: number
  problemCount: number
}

function compare(a: ComponentReference, b: ComponentReference, column: string) {
  if (column === "owner") {
    return (a.owner?.name ?? "").localeCompare(b.owner?.name ?? "")
  }

  if (column === "kind") {
    return a.kind.localeCompare(b.kind)
  }

  return a.name.localeCompare(b.name)
}

function compareComponents(a: ComponentSummary, b: ComponentSummary, column: string) {
  switch (column) {
    case "stories":
      return a.storyCount - b.storyCount
    case "health":
      return a.issueCount - b.issueCount
    case "changed":
      return (b.changedAt ?? "").localeCompare(a.changedAt ?? "")
    default:
      return compare(a, b, column)
  }
}

/** In Storybook order only the requested page stays in memory. Sorting keeps the sort keys, never the pictures. */
export async function componentPage(
  components: Listed<ComponentSummary>,
  request: ComponentRequest
): Promise<ComponentPage> {
  const { show, filter, kind, column, descending, from, count } = request
  const tab = LIBRARY_TABS.find((option) => option.value === show) ?? LIBRARY_TABS[0]
  const text = filter.trim().toLowerCase()
  const kinds = new Set<string>()
  const items: ComponentSummary[] = []
  const keys: ComponentSummary[] = []
  let total = 0

  for await (const item of components) {
    kinds.add(item.kind)

    if (!tab.includes(item) || (kind !== undefined && item.kind !== kind) || !item.name.toLowerCase().includes(text)) {
      continue
    }

    if (column) {
      keys.push({ ...item, picture: null })
    } else if (total >= from && items.length < count) {
      items.push(item)
    }

    total++
  }

  if (column) {
    keys.sort((a, b) => (descending ? -1 : 1) * compareComponents(a, b, column))
    const ids = new Set(keys.slice(from, from + count).map((item) => item.id))

    for await (const item of components) {
      if (ids.has(item.id)) {
        items.push(item)
      }

      if (items.length === ids.size) {
        break
      }
    }

    items.sort((a, b) => (descending ? -1 : 1) * compareComponents(a, b, column))
  }

  return { items, total, kinds: [...kinds] }
}

export function issueRows({ problems }: AccessibilityOverview) {
  const rows = new Map<string, { component: ComponentReference; titles: Set<string>; issueCount: number }>()

  for (const { title, issues } of problems) {
    for (const { component, picture } of issues) {
      const row = rows.get(component.id) ?? {
        component: { ...component, picture: picture ?? component.picture },
        titles: new Set<string>(),
        issueCount: 0
      }

      row.issueCount++
      row.titles.add(title)
      rows.set(component.id, row)
    }
  }

  return [...rows.values()].map((row) => ({ ...row, titles: [...row.titles] }))
}

export function issuePage(rows: IssueRow[], { column, descending, from, count }: SortChoice & ListPart): IssuePage {
  rows.sort(
    (a, b) =>
      (descending ? -1 : 1) *
      (column === "issues" ? a.issueCount - b.issueCount : compare(a.component, b.component, column))
  )

  return { items: rows.slice(from, from + count), total: rows.length }
}

export function summarizeIssues(data: AccessibilityOverview, { from, count }: ListPart): AccessibilitySummary {
  const { problems, featuredIssueIds } = data

  return {
    ...data,
    componentCount: issueRows(data).length,
    problemCount: problems.length,
    issueCount: problems.reduce((sum, p) => sum + p.issues.length, 0),
    problems: problems.slice(from, from + count).map((problem) => ({
      ...problem,
      issues: problem.issues.filter((issue, index) => index < 8 || featuredIssueIds.includes(issue.id))
    }))
  }
}
