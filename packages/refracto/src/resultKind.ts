import { uniq } from "es-toolkit"
import type { KindBefore, ResultKind } from "./contracts/runLines.ts"
import type {
  AccessibilityResult,
  IgnoreReasons,
  OwnDecisions,
  StoryOutcome,
  StoryResult,
  VisualResult
} from "./contracts/runRecord.ts"

/** Two kinds with the same name are the same. */
export const nameKind = (kind: ResultKind): string => JSON.stringify(kind)

/** What is saved about a result apart from the result itself. */
export interface KindContext {
  isMissing(this: void, image: string): boolean
  own: ResultKind["own"]
  before: KindBefore | undefined
}

/** Stands for a picture that isn't there. */
export const MISSING = "missing"
const APPROVED = "approved"
const NEW_ISSUE = { impact: "", help: "", helpUrl: "", tags: [], elements: [], isNew: true }

/** People decide in any order, and that doesn't make another kind. */
const toSorted = ({ failure, ignoreReasons, image, violations }: OwnDecisions): OwnDecisions => ({
  ...(image && { image }),
  ...(violations && { violations }),
  ...(failure && { failure }),
  ...(ignoreReasons && { ignoreReasons })
})

const sortByName = <Value>(byName: Readonly<Record<string, Value>>) =>
  Object.entries(byName).toSorted(([one], [other]) => (one < other ? -1 : 1))

export function findKind(result: StoryResult, { isMissing, own, before }: KindContext): ResultKind {
  const { baseline, decisions, heldApprovals, ignoreReasons, isFlaky, outcome } = result
  const accessibility = outcome.status === "captured" ? outcome.accessibility : null
  const newRules = accessibility ? listNewRules(accessibility) : []
  const visual = outcome.status === "captured" ? outcome.visual : null
  const previous = visual?.status === "new" ? visual.previous : null
  const hasEarlier = previous !== null || (outcome.status === "failed" && outcome.hasEarlierBaseline === true)
  const isUncompared = visual?.status === "changed" && isMissing(baseline?.ignored?.image ?? visual.baseline)
  const isDecided = Object.values(decisions).some((decision) => decision !== null)

  const number = numberReasons(newRules)

  return {
    outcome: visual?.status ?? (outcome.status === "failed" ? "failed" : "removed"),
    ...(outcome.status === "failed" && outcome.reason === "play" && { isTest: true }),
    ...(outcome.status === "failed" && outcome.isKnown && { isKnown: true }),
    ...(baseline?.failure && { hasRecord: true }),
    ...(baseline === null && !hasEarlier && { isFirst: true }),
    ...((visual?.status === "new" ? previous : visual || baseline?.image) && { hasBefore: true }),
    ...(isUncompared && { isUncompared }),
    ...(accessibility && isBlocking(accessibility) && { isBlocked: true }),
    ...(newRules.length > 0 && { newIssues: newRules.length }),
    ...(isFlaky && { isFlaky }),
    ...(isDecided && { decisions }),
    ...(heldApprovals && { heldApprovals }),
    ...number(ignoreReasons ? { ignoreReasons } : {}),
    ...(own && {
      own: Object.fromEntries(sortByName(own).map(([personId, one]) => [personId, number(toSorted(one))]))
    }),
    ...(before && {
      before: {
        ...before,
        ...(before.decisions && { decisions: number(before.decisions) }),
        ...(before.own && { own: number(toSorted(before.own)) })
      }
    })
  }
}

const isBlocking = (accessibility: AccessibilityResult) =>
  accessibility.status === "failed" ||
  (accessibility.status === "checked" && accessibility.strict && accessibility.violations.length > 0)

const listNewRules = (accessibility: AccessibilityResult): readonly string[] =>
  accessibility.status === "checked" && !accessibility.strict
    ? uniq(accessibility.violations.flatMap(({ isNew, rule }) => (isNew ? [rule] : [])))
    : []

/**
 * Numbers the reasons of one result, and the rules that they are for. Decisions only copy a reason from one place to another,
 * so what it says doesn't matter, but which ones are the same does. Otherwise, a run would have as many kinds as people have
 * given reasons.
 */
function numberReasons(newRules: readonly string[]) {
  const rules = new Map(newRules.map((rule, index) => [rule, index + 1]))
  const reasons = new Map<string, number>()

  function findNumber(known: Map<string, number>, text: string): number {
    const number = known.get(text) ?? known.size + 1
    known.set(text, number)

    return number
  }

  return <Decided extends { ignoreReasons?: IgnoreReasons }>(decided: Decided): Decided => {
    if (!decided.ignoreReasons) {
      return decided
    }

    // The rules get their numbers first, and then the reasons in the order of those. A stand-in has the same numbers then.
    const byRule = Object.entries(decided.ignoreReasons)
      .map(([rule, reason]) => [findNumber(rules, rule), reason] as const)
      .toSorted(([one], [other]) => one - other)

    return {
      ...decided,
      ignoreReasons: Object.fromEntries(byRule.map(([rule, reason]) => [rule, `reason ${findNumber(reasons, reason)}`]))
    }
  }
}

/** Leaves out what an earlier review remembered, because nobody can take that one back anymore. */
export function forgetEarlier(kind: ResultKind, review: number): ResultKind {
  if (!kind.before || kind.before.review === review) {
    return kind
  }

  const { before: _, ...rest } = kind

  return rest
}

/** Makes a result that every decision treats like those of this kind. Its key is the name of the kind. Nobody can show it. */
export function toStandIn(kind: ResultKind): StoryResult {
  const { decisions, hasBefore, hasRecord, heldApprovals, ignoreReasons, isFirst, isFlaky, outcome } = kind
  const image = hasBefore && outcome !== "new" ? APPROVED : null
  const key = nameKind(kind)

  return {
    key,
    storyId: key,
    title: "",
    name: "",
    mode: "",
    file: null,
    hasTest: false,
    durationMs: 0,
    baseline: isFirst
      ? null
      : { image, violations: {}, ...(hasRecord && { failure: { reason: "render", message: "" } }) },
    acceptedViolations: {},
    outcome: toOutcome(kind),
    decisions: decisions ?? { image: null, violations: null },
    ...(isFlaky && { isFlaky }),
    ...(heldApprovals && { heldApprovals }),
    ...(ignoreReasons && { ignoreReasons })
  }
}

function toOutcome(kind: ResultKind): StoryOutcome {
  const { hasBefore, isFirst, isKnown = false, isTest, isUncompared, outcome } = kind

  if (outcome === "removed") {
    return { status: "removed" }
  }

  if (outcome === "failed") {
    return {
      status: "failed",
      reason: isTest ? "play" : "render",
      message: "",
      image: null,
      content: null,
      isKnown,
      hasEarlierBaseline: !isFirst
    }
  }

  return {
    status: "captured",
    visual: toVisual(outcome, hasBefore === true, isUncompared === true),
    accessibility: toAccessibility(kind),
    content: null
  }
}

function toVisual(status: VisualResult["status"], hasBefore: boolean, isUncompared: boolean): VisualResult {
  switch (status) {
    case "unchanged":
      return { status, image: APPROVED, unstable: false }
    case "changed":
      return {
        status,
        image: "",
        baseline: isUncompared ? MISSING : APPROVED,
        comparison: { status: "unavailable" },
        unstable: false
      }
    case "new":
      return {
        status,
        image: "",
        previous: hasBefore
          ? {
              environment: { id: "", os: "linux", browser: "chromium", browserVersion: "" },
              image: APPROVED,
              comparison: { status: "unavailable" }
            }
          : null
      }
  }
}

function toAccessibility({ isBlocked, newIssues = 0 }: ResultKind): AccessibilityResult {
  if (isBlocked) {
    return { status: "failed", message: "" }
  }

  const violations = Array.from({ length: newIssues }, (_, index) => ({ ...NEW_ISSUE, rule: String(index + 1) }))

  return newIssues > 0 ? { status: "checked", reused: false, strict: false, violations } : { status: "off" }
}
