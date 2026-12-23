import { uniqBy } from "es-toolkit"
import type { AccessibilityOverview, ComponentReference, OpenIssue, Problem } from "../../../review/model.ts"

export interface ComponentProblems {
  component: ComponentReference
  /** What is wrong with it, without repeats. */
  titles: readonly string[]
  issues: readonly OpenIssue[]
}

/** The components that have a problem, such as "Table, Tree". */
export function listComponents({ issues }: Problem): readonly string[] {
  return uniqBy([...issues], ({ component }) => component.id).map(({ component }) => component.name)
}

/** The same issues, sorted by who has to fix them. */
export function groupByComponent({ problems }: AccessibilityOverview): readonly ComponentProblems[] {
  const groups = new Map<string, { component: ComponentReference; titles: Set<string>; issues: OpenIssue[] }>()

  for (const { title, issues } of problems) {
    for (const issue of issues) {
      const { component } = issue
      const group = groups.get(component.id) ?? { component, titles: new Set<string>(), issues: [] }
      group.titles.add(title)
      group.issues.push(issue)
      groups.set(component.id, group)
    }
  }

  return [...groups.values()].map(({ component, titles, issues }) => ({ component, titles: [...titles], issues }))
}

/** Everything a coding agent or a colleague needs to make the change. */
export function describeFixes(problem: Problem, issues: readonly OpenIssue[]): string {
  return issues
    .map(({ component, story, rule, html, fix }) => {
      const heading = `${problem.title} in ${component.name} ${story} (${problem.standard}, axe-core rule ${rule}).`

      return fix
        ? `${heading}\nIn ${fix.file}, replace\n  ${fix.remove}\nwith\n  ${fix.add}`
        : `${heading}\n${problem.need}.\nElement: ${html}\nMore: ${problem.url}`
    })
    .join("\n\n")
}

export function toCsv(problems: readonly Problem[]): string {
  const rows = problems.flatMap(({ title, level, standard, issues }) =>
    issues.map(({ component, story, rule, file, fix }) => [
      component.name,
      story,
      title,
      level,
      standard,
      rule,
      fix?.file ?? file ?? "",
      component.owner?.name ?? ""
    ])
  )

  return [
    "Component,Story,Issue,Severity,Standard,Rule,File,Owner",
    ...rows.map((cells) => cells.map(quoteCell).join(","))
  ].join("\n")
}

/** A spreadsheet runs a cell that starts with one of these signs, so an apostrophe turns it back into text. */
function quoteCell(text: string): string {
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text

  return `"${safe.replaceAll('"', '""')}"`
}
