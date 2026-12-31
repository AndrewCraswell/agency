import { uniqBy } from "es-toolkit"
import type { OpenIssue, Problem } from "../../../review/model.ts"

/** The components that have a problem, such as "Table, Tree". */
export function listComponents({ issues }: Problem): readonly string[] {
  return uniqBy([...issues], ({ component }) => component.id).map(({ component }) => component.name)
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
