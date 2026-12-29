import { findClosestNames } from "@better-apps/refracto/closestNames"
import { CommandError } from "@better-apps/refracto/commandError"
import type { RunRecord, StoryResult, Violation } from "@better-apps/refracto/contracts/runRecord"
import { describeIssues } from "@better-apps/refracto/review/local/describeIssues"
import type { Issue } from "@better-apps/refracto/review/model"
import { uniq } from "es-toolkit"
import { findByName, loadLatestRun } from "./decide.ts"
import { joinIssues } from "./issues.ts"
import { loadProjectConfig } from "./openProject.ts"
import { describeDashboardRun, isOtherRun, readOtherRun, type OtherRun, type OtherRunFlags } from "./otherRun.ts"
import { findTextStream, print, printJson } from "./output.ts"
import type { IssueState } from "./screens/drawStoryIssues.ts"
import { drawStoryIssues } from "./screens/drawStoryIssues.ts"
import type { KeyStore } from "./signIn/keyStore.ts"
import { readTerminal } from "./terminal/readTerminal.ts"
import { describeAge, firstLine } from "./viewRun.ts"

export interface StoryIssuesFlags extends OtherRunFlags {
  json?: boolean
  rule?: string | undefined
}

/** Shows every accessibility issue of a story, with each element. Returns the exit code. */
export async function showStoryIssues(name: string, flags: StoryIssuesFlags, keys?: KeyStore): Promise<number> {
  if (isOtherRun(flags)) {
    return readOtherRun(flags, async (other) => showIssuesIn(other.run, name, flags, other), keys)
  }

  return showIssuesIn(await loadLatestRun(await loadProjectConfig()), name, flags, null)
}

async function showIssuesIn(
  run: RunRecord,
  name: string,
  { json = false, rule }: StoryIssuesFlags,
  other: OtherRun | null
): Promise<number> {
  const options = other?.options ?? ""
  const decideOptions = other ? other.decideOptions : ""
  const results = findByName(run.results, [name], other ? { run: "This run", options } : undefined)
  const violations = joinIssues(results, listViolations)
  const storyId = results[0]!.storyId

  const problem = findCheckProblem(results)

  if (rule !== undefined && problem === null) {
    checkRule(rule, violations, `refracto accessibility ${name}${options}`)
  }

  const issues = describeIssues(results).flatMap((issue) => {
    const violation = violations.find((found) => found.rule === issue.rule)

    return violation && (rule === undefined || issue.rule === rule) ? [{ issue, violation }] : []
  })

  const hasNew = issues.some(({ issue }) => stateOf(issue) === "new")
  const code = hasNew || problem !== null ? 1 : 0

  if (json) {
    printJson({
      run: { id: run.id, branch: run.branch, ...describeDashboardRun(run, other?.dashboard ?? null) },
      story: storyId,
      problem,
      issues: issues.map(({ issue, violation }) => ({
        rule: issue.rule,
        title: issue.title,
        level: issue.level.toLowerCase(),
        standard: nameStandard(issue),
        helpUrl: issue.helpUrl,
        state: stateOf(issue),
        reason: Object.values(issue.reasons)[0] ?? null,
        modes: Object.keys(issue.states),
        elements: violation.elements.map(({ target, html, message, contrast }) => ({ target, html, message, contrast }))
      }))
    })

    return code
  }

  const modes = uniq(results.map(({ mode }) => mode))

  const view = {
    story: firstLine(storyId),
    file: firstLine(results[0]!.file ?? ""),
    age: describeAge(run.startedAt, new Date()),
    problem: problem === null ? null : firstLine(problem),
    empty: describeEmpty(results),
    issues: issues.map(({ issue, violation }) => {
      const having = Object.keys(issue.states)

      return {
        title: firstLine(issue.title),
        rule: firstLine(issue.rule),
        standard: nameStandard(issue),
        impact: violation.impact,
        state: stateOf(issue),
        reason: firstLine(Object.values(issue.reasons)[0] ?? ""),
        onlyIn: having.length < modes.length ? having.map(firstLine).join(", ") : null,
        elements: violation.elements.map(({ html, message, contrast }) => ({
          html: firstLine(html),
          message: firstLine(message),
          contrast
        }))
      }
    }),
    next: [
      ...(hasNew && decideOptions !== null
        ? [{ command: `refracto ignore ${name}${decideOptions} --reason "Fix is planned"`, reason: "" }]
        : []),
      { command: `refracto show ${name}${options}`, reason: "See the picture" }
    ]
  }

  print(drawStoryIssues(view, await readTerminal(findTextStream())))

  return code
}

function listViolations({ outcome }: StoryResult): Violation[] {
  return outcome.status === "captured" && outcome.accessibility.status === "checked"
    ? [...outcome.accessibility.violations]
    : []
}

/** An issue that is new in one mode is new. */
function stateOf({ states }: Pick<Issue, "states">): IssueState {
  const all = Object.values(states)

  if (all.includes("new")) {
    return "new"
  }

  return all.includes("ignored") ? "ignored" : "known"
}

/** Such as "1.4.3 AA". A rule that is only good practice has none. */
const nameStandard = ({ standard }: Pick<Issue, "standard">) =>
  standard?.criterion ? [standard.criterion, standard.level].filter(Boolean).join(" ") : null

/** Why nobody knows about the issues of a story, or null when its check finished. */
function findCheckProblem(results: readonly StoryResult[]): string | null {
  const messages = results.flatMap(({ outcome }) => {
    if (outcome.status === "failed") {
      return ["The story failed, so nothing checked it."]
    }

    return outcome.status === "captured" && outcome.accessibility.status === "failed"
      ? [outcome.accessibility.message]
      : []
  })

  return messages[0] ?? null
}

/** Fails for a rule that the story doesn't break. A mistyped one would otherwise look like a story without issues. */
function checkRule(rule: string, violations: readonly Violation[], next: string): void {
  const rules = violations.map((violation) => violation.rule)

  if (!rules.includes(rule)) {
    const [closest] = findClosestNames(rule, rules)

    throw new CommandError(`This story doesn't break the rule ${rule}.${closest ? ` Did you mean ${closest}?` : ""}`, {
      code: "invalidOption",
      next
    })
  }
}

function describeEmpty(results: readonly StoryResult[]): string {
  const wasChecked = results.some(
    ({ outcome }) => outcome.status === "captured" && outcome.accessibility.status === "checked"
  )

  return wasChecked ? "No accessibility issues" : "Accessibility isn't checked in this story"
}
