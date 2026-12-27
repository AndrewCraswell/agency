import { groupBy, minBy, uniq } from "es-toolkit"
import type { RunRecord } from "../../contracts/runRecord.ts"
import { isOnMain } from "../../engine/mainBranch.ts"
import type { AccessibilityOverview, IssueLevel, OpenIssue, Problem } from "../model.ts"
import { isOpenIssue } from "../verdicts.ts"
import { describeChange, listChangedStories } from "./describeChanges.ts"
import { describeLevel, describeStandard } from "./describeIssues.ts"
import { backgroundOf } from "./describeMode.ts"
import { describeStory } from "./describeStory.ts"
import { countOpenIssues, findMainRun, findOpenViolations, type OpenViolation } from "./findOpenViolations.ts"
import { listNewestOfBranches } from "./findReplacedRuns.ts"
import { framePicture } from "./frameContent.ts"
import type { FindPicture } from "./pictures.ts"
import { describeRule } from "./rules.ts"

const WEEKS_SHOWN = 8
const WEEK_MS = 7 * 24 * 60 * 60 * 1000
const FEATURED_COUNT = 4

const LEVEL_ORDER: Record<IssueLevel, number> = { Critical: 0, Serious: 1, Moderate: 2 }

export async function describeAccessibility(
  runs: readonly RunRecord[],
  now: Date,
  findPicture: FindPicture
): Promise<AccessibilityOverview> {
  const run = findMainRun(runs)

  if (!run) {
    return { problems: [], featuredIssueIds: [], openByWeek: [], stopped: null }
  }

  const byRule = Object.values(groupBy(findOpenViolations(run), ({ violation }) => violation.rule))

  const [described, stopped] = await Promise.all([
    Promise.all(byRule.map((violations) => describeProblem(run, violations, findPicture))),
    describeStopped(runs, findPicture)
  ])

  const problems = described
    .filter(({ issues }) => issues.length > 0)
    .toSorted((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level] || b.issues.length - a.issues.length)

  return {
    problems,
    featuredIssueIds: problems[0]?.issues.slice(0, FEATURED_COUNT).map(({ id }) => id) ?? [],
    openByWeek: countByWeek(runs, now),
    stopped
  }
}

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
function countByWeek(runs: readonly RunRecord[], now: Date): AccessibilityOverview["openByWeek"] {
  const history = runs.filter(isOnMain)
  const weeks = Array.from({ length: WEEKS_SHOWN }, (_, index) => now.getTime() - (WEEKS_SHOWN - 1 - index) * WEEK_MS)

  return weeks.flatMap((end) => {
    const latest = history.find(({ startedAt }) => Date.parse(startedAt) <= end)

    return latest ? [{ week: new Date(end).toISOString(), count: countOpenIssues(latest) }] : []
  })
}

/** Finds the newest review that holds back a new problem. */
async function describeStopped(
  runs: readonly RunRecord[],
  findPicture: FindPicture
): Promise<AccessibilityOverview["stopped"]> {
  for (const run of listNewestOfBranches(runs).filter(({ review }) => !review)) {
    const stories = listChangedStories(run).filter((results) =>
      results.every(({ decisions }) => decisions.violations === null)
    )

    const changes = await Promise.all(stories.map((results) => describeChange(run, results, findPicture)))
    const stopped = changes.filter(({ issues }) => issues.some(isOpenIssue))
    const shot = stopped[0]?.shots.find(({ after }) => after)

    if (stopped[0] && shot?.after) {
      return {
        count: stopped.flatMap(({ issues }) => issues.filter(isOpenIssue)).length,
        runId: run.id,
        runTitle: run.title ?? `Run on ${run.branch}`,
        changeId: stopped[0].id,
        kind: stopped[0].kind,
        picture: shot.after,
        boxes: stopped[0].issues.flatMap(({ boxes }) => boxes[shot.id] ?? []).slice(0, 1)
      }
    }
  }

  return null
}
