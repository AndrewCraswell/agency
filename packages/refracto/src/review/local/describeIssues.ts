import type { StoryResult, Violation } from "../../contracts/runRecord.ts"
import type { Box, Issue, IssueLevel, IssueState, Standard } from "../model.ts"
import { isOpenIssue } from "../verdicts.ts"
import { describeRule } from "./rules.ts"

/** The ID of the issue that a story has when its check didn’t finish. */
export const FAILED_CHECK = "check"

interface FoundIssue {
  violation: Violation
  canAccept: boolean
  targets: ReadonlySet<string>
  states: Record<string, IssueState>
  reasons: Record<string, string>
  boxes: Record<string, readonly Box[]>
}

/**
 * Lists the rules that a story breaks, new ones first. A rule is one issue however many elements and modes break it,
 * because that's also how baselines remember it.
 */
export function describeIssues(results: readonly StoryResult[]): Issue[] {
  const failedChecks = results.flatMap(({ mode, outcome }) =>
    outcome.status === "captured" && outcome.accessibility.status === "failed"
      ? [{ mode, message: outcome.accessibility.message }]
      : []
  )

  const issues = [
    ...[...findIssues(results).values()].map(describeIssue),
    ...(failedChecks.length > 0 ? [describeFailedCheck(failedChecks)] : [])
  ]

  return issues.toSorted((a, b) => rank(a) - rank(b)).map((issue, index) => ({ ...issue, number: index + 1 }))
}

/** Those to decide on come first, and those that were there before come last. */
function rank(issue: Pick<Issue, "states">): number {
  if (isOpenIssue(issue)) {
    return 0
  }

  return Object.values(issue.states).includes("ignored") ? 1 : 2
}

function findIssues(results: readonly StoryResult[]): ReadonlyMap<string, FoundIssue> {
  const issues = new Map<string, FoundIssue>()

  for (const { mode, outcome, decisions, ignoreReasons } of results) {
    if (outcome.status !== "captured" || outcome.accessibility.status !== "checked") {
      continue
    }

    const { strict, violations } = outcome.accessibility

    for (const violation of violations) {
      const { rule, elements } = violation
      const known = issues.get(rule)
      const state = describeState(violation, { strict, decisions })
      const reason = state === "ignored" ? ignoreReasons?.[rule] : undefined

      issues.set(rule, {
        violation: known?.violation ?? violation,
        canAccept: !strict,
        targets: new Set([...(known?.targets ?? []), ...elements.map(({ target }) => target)]),
        states: { ...known?.states, [mode]: state },
        reasons: { ...known?.reasons, ...(reason && { [mode]: reason }) },
        boxes: { ...known?.boxes, [mode]: elements.flatMap(({ box }) => (box ? [box] : [])) }
      })
    }
  }

  return issues
}

/** A story that allows no issues treats every one of them as new, whatever anyone accepted. */
function describeState(
  { isNew }: { isNew: boolean },
  { strict, decisions }: { strict: boolean; decisions: StoryResult["decisions"] }
): IssueState {
  if (strict) {
    return "new"
  }

  if (!isNew) {
    return "known"
  }

  return decisions.violations === "accepted" ? "ignored" : "new"
}

function describeIssue(found: FoundIssue): Omit<Issue, "number"> {
  const { violation, canAccept, targets, states, reasons, boxes } = found

  return {
    id: violation.rule,
    title: describeRule(violation).title,
    rule: violation.rule,
    level: describeLevel(violation.impact),
    element: [...targets].join(", "),
    standard: readStandard(violation.tags),
    helpUrl: violation.helpUrl || null,
    advice: violation.elements[0]?.message ?? violation.help,
    states,
    reasons,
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
export function readStandard(tags: Violation["tags"]): Standard {
  const criterion = tags.find((tag) => /^wcag\d{3,}$/.test(tag))?.slice(4)
  const level = tags.map((tag) => /^wcag\d+(?<level>a{1,3})$/.exec(tag)?.groups?.level).find(Boolean)

  return criterion
    ? {
        criterion: `${criterion[0]}.${criterion[1]}.${criterion.slice(2)}`,
        level: level?.toUpperCase() ?? null
      }
    : { criterion: null, level: null }
}

function describeFailedCheck(checks: readonly { mode: string; message: string }[]): Omit<Issue, "number"> {
  return {
    id: FAILED_CHECK,
    title: "The accessibility check didn’t finish",
    rule: "axe-core",
    level: "Serious",
    element: null,
    standard: null,
    helpUrl: null,
    advice: `${checks.at(-1)?.message ?? ""}\nRun Refracto again.`.trim(),
    states: Object.fromEntries(checks.map(({ mode }) => [mode, "new" as const])),
    reasons: {},
    canAccept: false,
    boxes: Object.fromEntries(checks.map(({ mode }) => [mode, []]))
  }
}
