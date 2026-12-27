import { groupBy } from "es-toolkit"
import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { ComponentDetails, ComponentStory, ComponentSummary, ComponentVersion, Picture } from "../model.ts"
import { describeChange, findChangedAreas, findVerdict, isChange, listChangedStories } from "./describeChanges.ts"
import { backgroundOf, describeModes } from "./describeMode.ts"
import { describePerson } from "./describeRun.ts"
import { describeStory } from "./describeStory.ts"
import { countOpenIssues, findMainRun } from "./findOpenViolations.ts"
import { listNewestOfBranches } from "./findReplacedRuns.ts"
import { framePicture } from "./frameContent.ts"
import type { FindPicture } from "./pictures.ts"

const MOST_VERSIONS = 20

/** Groups the stories that still exist by the component they show. */
function groupByComponent(run: RunRecord): Record<string, StoryResult[]> {
  return groupBy(
    run.results.filter(({ outcome }) => outcome.status !== "removed"),
    (result) => describeStory(result).id
  )
}

export async function listComponents(
  runs: readonly RunRecord[],
  findPicture: FindPicture
): Promise<ComponentSummary[]> {
  const latest = findMainRun(runs)

  if (!latest) {
    return []
  }

  const inReview = findComponentsInReview(runs)
  const changeDates = findChangeDates(runs)

  return Promise.all(
    Object.entries(groupByComponent(latest)).map(([id, results]) =>
      summarizeComponent({
        id,
        results,
        latest,
        isInReview: inReview.has(id),
        changedAt: changeDates.get(id) ?? null,
        findPicture
      })
    )
  )
}

export async function describeComponent(
  runs: readonly RunRecord[],
  id: string,
  findPicture: FindPicture
): Promise<ComponentDetails | null> {
  const latest = findMainRun(runs)
  const results = latest && groupByComponent(latest)[id]

  if (!latest || !results) {
    return null
  }

  const openRun = listNewestOfBranches(runs).find((run) => findComponentsInReview([run]).has(id))
  const openChange = openRun && listChangedStories(openRun).find(([first]) => first && describeStory(first).id === id)

  const [summary, stories, versions] = await Promise.all([
    summarizeComponent({
      id,
      results,
      latest,
      isInReview: Boolean(openRun),
      changedAt: findChangeDates(runs).get(id) ?? null,
      findPicture
    }),
    describeStories(latest, results, findPicture),
    describeVersions(runs, id, findPicture)
  ])

  return {
    ...summary,
    modes: describeModes(latest),
    stories,
    versions,
    openChange: openRun && openChange?.[0] ? { runId: openRun.id, changeId: openChange[0].storyId } : null
  }
}

async function summarizeComponent(options: {
  id: string
  results: readonly StoryResult[]
  latest: RunRecord
  isInReview: boolean
  changedAt: string | null
  findPicture: FindPicture
}): Promise<ComponentSummary> {
  const { id, results, latest, isInReview, changedAt, findPicture } = options
  const { component, kind } = describeStory(results[0]!)
  const pictured = results.find((result) => findApprovedImage(result)) ?? results[0]!

  return {
    id,
    name: component,
    kind,
    picture: await findApprovedPicture(latest, pictured, findPicture),
    owner: null,
    storyCount: new Set(results.map(({ storyId }) => storyId)).size,
    issueCount: countOpenIssues(latest, results),
    hasFlakyStory: results.some(({ isFlaky }) => isFlaky),
    isInReview,
    changedAt
  }
}

async function describeStories(
  run: RunRecord,
  results: readonly StoryResult[],
  findPicture: FindPicture
): Promise<ComponentStory[]> {
  return Promise.all(
    Object.values(groupBy(results, ({ storyId }) => storyId)).map(async (modes) => {
      const [first] = modes

      const pictures = await Promise.all(
        modes.map(async (result) => [result.mode, await findApprovedPicture(run, result, findPicture)] as const)
      )

      return {
        id: first!.storyId,
        name: first!.name,
        isFlaky: modes.some(({ isFlaky }) => isFlaky),
        file: first!.file,
        pictures: Object.fromEntries(pictures.filter((entry): entry is [string, Picture] => entry[1] !== null))
      }
    })
  )
}

/** Lists the approved changes to a component, the newest first. */
async function describeVersions(
  runs: readonly RunRecord[],
  id: string,
  findPicture: FindPicture
): Promise<ComponentVersion[]> {
  const versions = runs
    .flatMap((run) => {
      const changed = run.results.find((result) => describeStory(result).id === id && isApprovedChange(result))

      return changed ? [{ run, changed }] : []
    })
    .slice(0, MOST_VERSIONS)

  return Promise.all(
    versions.map(async ({ run, changed }) => {
      const { shots } = await describeChange(run, [changed], findPicture)

      return {
        id: run.id,
        title: run.title ?? `Run on ${run.branch}`,
        author: run.author && describePerson(run.author),
        approvedAt: run.review?.submittedAt ?? run.startedAt,
        shot: shots[0]!
      }
    })
  )
}

/** Finds when a change to each component was last approved. */
function findChangeDates(runs: readonly RunRecord[]): Map<string, string> {
  const dates = new Map<string, string>()

  for (const run of runs.toReversed()) {
    for (const result of run.results.filter(isApprovedChange)) {
      dates.set(describeStory(result).id, run.review?.submittedAt ?? run.startedAt)
    }
  }

  return dates
}

function isApprovedChange({ outcome, decisions }: StoryResult): boolean {
  return outcome.status === "captured" && outcome.visual.status !== "unchanged" && decisions.image === "accepted"
}

/** Finds how a story looks once the decisions made so far are applied. A new story has only one picture to show. */
function findApprovedImage(result: StoryResult): string | null {
  const { baseline, outcome } = result

  if (outcome.status !== "captured") {
    return baseline?.image ?? null
  }

  return outcome.visual.status === "unchanged" || isApprovedChange(result)
    ? outcome.visual.image
    : (baseline?.image ?? outcome.visual.image)
}

export async function findApprovedPicture(
  run: RunRecord,
  result: StoryResult,
  findPicture: FindPicture
): Promise<Picture | null> {
  const image = findApprovedImage(result)
  const picture = image ? await findPicture(image, backgroundOf(run, result.mode)) : null

  return picture && framePicture(picture, result, findChangedAreas(result))
}

function findComponentsInReview(runs: readonly RunRecord[]): Set<string> {
  return new Set(listWaitingStories(runs).map(({ results }) => describeStory(results[0]!).id))
}

/** A story of one run, in every mode that it has. */
export interface SavedStory {
  run: RunRecord
  results: readonly StoryResult[]
}

/** Lists the stories that someone still has to look at. The newest run comes first. */
export function listWaitingStories(runs: readonly RunRecord[]): SavedStory[] {
  return listNewestOfBranches(runs)
    .filter(({ review }) => !review)
    .flatMap((run) => listChangedStories(run).map((results) => ({ run, results })))
    .filter(({ run, results }) => results.some((result) => isChange(result) && findVerdict(run, result) === null))
}
