import { groupBy, minBy, uniq } from "es-toolkit"
import type { RunRecord } from "../../contracts/runRecord.ts"
import type { RunBrief } from "../briefStore.ts"
import type { AccessibilityOverview, IssueLevel, OpenIssue, Problem } from "../model.ts"
import { isOpenIssue } from "../verdicts.ts"
import { describeChange, listChangedStories } from "./describeChanges.ts"
import { describeLevel, describeStandard } from "./describeIssues.ts"
import { backgroundOf } from "./describeMode.ts"
import { describeStory } from "./describeStory.ts"
import { findOpenViolations, type OpenViolation } from "./findOpenViolations.ts"
import { isWaiting } from "./findReplacedRuns.ts"
import { framePicture } from "./frameContent.ts"
import type { FindPicture } from "./pictures.ts"
import { describeRule } from "./rules.ts"

const WEEKS_SHOWN = 8
const WEEK_MS = 7 * 24 * 60 * 60 * 1000
const FEATURED_COUNT = 4

const LEVEL_ORDER: Record<IssueLevel, number> = { Critical: 0, Serious: 1, Moderate: 2 }

/** Lists the open issues of the run that shows the project as it is now, by the rule that they break. */
export async function describeProblems(run: RunRecord, findPicture: FindPicture): Promise<readonly Problem[]> {
  const byRule = Object.values(groupBy(findOpenViolations(run), ({ violation }) => violation.rule))

  const problems = await Promise.all(byRule.map((violations) => describeProblem(run, violations, findPicture)))

  return problems
    .filter(({ issues }) => issues.length > 0)
    .toSorted((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || b.issues.length - a.issues.length)
}

/** The issues whose pictures introduce the first problem. */
export const pickFeatured = ([first]: readonly Problem[]): AccessibilityOverview["featuredIssueIds"] =>
  first?.issues.slice(0, FEATURED_COUNT).map(({ id }) => id) ?? []

async function describeProblem(
  run: RunRecord,
  violations: readonly OpenViolation[],
  findPicture: FindPicture
): Promise<Problem> {
  const { violation } = violations[0]!
  const { rule, help, helpUrl, impact, tags } = violation
  const { title, kind, affects } = describeRule(violation)

  const required = violations.flatMap(({ violation: { elements } }) => elements).find(({ contrast }) => contrast)
    ?.contrast?.required

  const issues = await Promise.all(violations.map((violation) => describeOpenIssue(run, violation, findPicture)))

  return {
    id: rule,
    title,
    level: describeLevel(impact),
    kind,
    affects,
    standard: describeStandard(tags),
    need: required ? `Needs ${required} or more` : help,
    url: helpUrl,
    isShared: false,
    colors: null,
    issues: issues.filter((issue) => issue !== null)
  }
}

async function describeOpenIssue(
  run: RunRecord,
  { result, violation: { rule, elements } }: OpenViolation,
  findPicture: FindPicture
): Promise<OpenIssue | null> {
  const { id, component, kind } = describeStory(result)
  const image = result.outcome.status === "captured" ? result.outcome.visual.image : null
  const screenshot = image ? await findPicture(image, backgroundOf(run, result.mode)) : null

  if (!screenshot) {
    return null
  }

  const boxes = elements.flatMap(({ box }) => (box ? [box] : []))
  const picture = framePicture(screenshot, result, boxes)

  const faintest = minBy(
    elements.flatMap(({ contrast }) => contrast ?? []),
    ({ ratio }) => ratio
  )

  return {
    id: `${result.storyId} ${rule}`,
    storyId: result.storyId,
    story: result.name,
    file: result.file,
    component: { id, name: component, kind, picture, owner: null },
    rule,
    html: uniq(elements.map(({ html }) => html)).join("\n"),
    picture,
    rings: boxes.map((box) => ({ box, label: null })),
    result: faintest ? `${faintest.ratio}:1` : null,
    fix: null
  }
}

/** Counts what was open on the main branch at the end of each week, starting with the first week that has a run. */
export async function countByWeek(
  now: Date,
  findNewestBefore: (end: Date) => Promise<Pick<RunBrief, "openIssueCount"> | null>
): Promise<AccessibilityOverview["openByWeek"]> {
  const ends = Array.from(
    { length: WEEKS_SHOWN },
    (_, index) => new Date(now.getTime() - (WEEKS_SHOWN - 1 - index) * WEEK_MS)
  )

  const weeks = await Promise.all(
    ends.map(async (end) => {
      const latest = await findNewestBefore(end)

      return latest ? [{ week: end.toISOString(), count: latest.openIssueCount }] : []
    })
  )

  return weeks.flat()
}

/** Finds the new issues that a run holds back while it waits for a review. */
export async function describeStopped(run: RunRecord, findPicture: FindPicture): Promise<RunBrief["stopped"]> {
  const stories = isWaiting(run)
    ? listChangedStories(run).filter((results) => results.every(({ decisions }) => decisions.violations === null))
    : []

  const changes = await Promise.all(stories.map((results) => describeChange(run, results, findPicture)))
  const stopped = changes.filter(({ issues }) => issues.some(isOpenIssue))
  const shot = stopped[0]?.shots.find(({ after }) => after)

  return stopped[0] && shot?.after
    ? {
        count: stopped.flatMap(({ issues }) => issues.filter(isOpenIssue)).length,
        changeId: stopped[0].id,
        kind: stopped[0].kind,
        picture: shot.after,
        boxes: stopped[0].issues.flatMap(({ boxes }) => boxes[shot.id] ?? []).slice(0, 1)
      }
    : null
}
