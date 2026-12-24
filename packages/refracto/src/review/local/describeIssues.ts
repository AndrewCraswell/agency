import type { StoryResult, Violation } from "../../contracts/runRecord.ts"
import type { Box, Issue, IssueLevel, PassedCheck } from "../model.ts"
import { describeRule } from "./rules.ts"

interface FoundIssue {
  violation: Violation
  isNew: boolean
  /** It is new in at least one mode where nobody has accepted it. */
  isOpen: boolean
  canAccept: boolean
  targets: ReadonlySet<string>
  boxes: Record<string, readonly Box[]>
}

/**
 * Lists the rules that a story breaks, new ones first. A rule is one issue however many elements and modes break it,
 * because that's also how baselines remember it.
 */
export function describeIssues(results: readonly StoryResult[]): Issue[] {
  const failedChecks = results.flatMap(({ outcome }) =>
    outcome.status === "captured" && outcome.accessibility.status === "failed" ? [outcome.accessibility.message] : []
  )
  const failedCheck = failedChecks.at(-1)
  const issues = [
    ...[...findIssues(results).values()].map(describeIssue),
    ...(failedCheck === undefined ? [] : [describeFailedCheck(failedCheck)])
  ]

  return issues
    .toSorted((a, b) => Number(b.isNew) - Number(a.isNew))
    .map((issue, index) => ({ ...issue, number: index + 1 }))
}

function findIssues(results: readonly StoryResult[]): ReadonlyMap<string, FoundIssue> {
  const issues = new Map<string, FoundIssue>()

  for (const { mode, outcome, decisions } of results) {
    if (outcome.status !== "captured" || outcome.accessibility.status !== "checked") {
      continue
    }

    const { strict, violations } = outcome.accessibility

    for (const violation of violations) {
      const { rule, elements } = violation
      const known = issues.get(rule)

      issues.set(rule, {
        violation: known?.violation ?? violation,
        isNew: violation.isNew || strict || known?.isNew === true,
        isOpen: strict || (violation.isNew && decisions.violations !== "accepted") || known?.isOpen === true,
        canAccept: !strict,
        targets: new Set([...(known?.targets ?? []), ...elements.map(({ target }) => target)]),
        boxes: { ...known?.boxes, [mode]: elements.flatMap(({ box }) => (box ? [box] : [])) }
      })
    }
  }

  return issues
}

function describeIssue(found: FoundIssue): Omit<Issue, "number"> {
  const { violation, isNew, isOpen, canAccept, targets, boxes } = found

  return {
    id: violation.rule,
    title: describeRule(violation).title,
    rule: violation.rule,
    level: describeLevel(violation.impact),
    element: [...targets].join(", "),
    standard: describeStandard(violation.tags),
    advice: violation.elements[0]?.message ?? violation.help,
    isNew,
    isAccepted: isNew && !isOpen,
    canAccept,
    boxes
  }
}

export function describeLevel(impact: string): IssueLevel {
  if (impact === "critical") {
    return "Critical"
  }

  return impact === "serious" ? "Serious" : "Moderate"
}

/** Reads the WCAG criterion and its level from axe's labels. For example, `wcag2aa` and `wcag143` are WCAG 1.4.3 AA. */
export function describeStandard(tags: Violation["tags"]): string {
  const { criterion, level } = readStandard(tags)

  return criterion ? ["WCAG", criterion, level].filter(Boolean).join(" ") : "Best practice"
}

/** The same in two parts, such as "1.4.3" and "AA". Both are null for a rule that is only good practice. */
export function readStandard(tags: Violation["tags"]): Pick<PassedCheck, "criterion" | "level"> {
  const criterion = tags.find((tag) => /^wcag\d{3,}$/.test(tag))?.slice(4)
  const level = tags.map((tag) => /^wcag\d+(?<level>a{1,3})$/.exec(tag)?.groups?.level).find(Boolean)

  return criterion
    ? {
        criterion: `${criterion[0]}.${criterion[1]}.${criterion.slice(2)}`,
        level: level?.toUpperCase() ?? null
      }
    : { criterion: null, level: null }
}

function describeFailedCheck(message: string): Omit<Issue, "number"> {
  return {
    id: "check",
    title: "The accessibility check didn’t finish",
    rule: "axe-core",
    level: "Serious",
    element: "The whole story",
    standard: "Run Refracto again",
    advice: message,
    isNew: true,
    canAccept: false,
    boxes: {}
  }
}
