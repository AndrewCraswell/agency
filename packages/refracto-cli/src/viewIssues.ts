import type { StoryResult, Violation } from "@better-apps/refracto/contracts/runRecord"
import { readStandard } from "@better-apps/refracto/review/local/describeIssues"
import { joinIssues } from "./issues.ts"
import type { IssueOnScreen } from "./screens/drawIssue.ts"
import { firstLine } from "./viewRun.ts"

export interface ViewedIssue {
  issue: IssueOnScreen
  /** The results with this issue. The picture of `shown` is one of them, or it can't show where the issue is. */
  having: readonly StoryResult[]
  isInPicture: boolean
}

/**
 * Describes the issues of a story for a screen that has the picture of one mode. Issues that only other modes have are
 * named, because their places can differ.
 */
export function viewIssues(
  shown: StoryResult,
  results: readonly StoryResult[],
  listIssues: (result: StoryResult) => Violation[]
): ViewedIssue[] {
  return joinIssues(results, listIssues).map(({ elements, help, impact, rule, tags }) => {
    const find = (result: StoryResult) => listIssues(result).find((issue) => issue.rule === rule)
    const having = results.filter(find)
    const inPicture = find(shown)
    const { criterion, level } = readStandard(tags)

    return {
      having,
      isInPicture: inPicture !== undefined,
      issue: {
        title: firstLine(help),
        rule: firstLine(rule),
        standard: criterion && [criterion, level].filter(Boolean).join(" "),
        impact,
        html: firstLine(elements[0]?.html ?? ""),
        elements: elements.length,
        boxes: (inPicture?.elements ?? []).flatMap(({ box }) => (box ? [box] : [])),
        onlyIn: inPicture ? null : having.map(({ mode }) => firstLine(mode)).join(", ")
      }
    }
  })
}
