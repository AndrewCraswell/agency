import { groupBy } from "es-toolkit"
import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { ApprovedChange } from "../briefStore.ts"
import type { ComponentDetails, ComponentStory, ComponentSummary, ComponentVersion, Picture } from "../model.ts"
import { findApprovedImage, findApprovedPicture } from "./approvedPicture.ts"
import { describeModes } from "./describeMode.ts"
import { describePerson } from "./describePerson.ts"
import { titleOf } from "./describeRun.ts"
import { describeStory } from "./describeStory.ts"
import { countOpenIssues } from "./findOpenViolations.ts"
import type { FindPicture } from "./pictures.ts"

/** Groups the stories that still exist by the component they show. */
export function groupByComponent(run: RunRecord): Record<string, StoryResult[]> {
  return groupBy(
    run.results.filter(({ outcome }) => outcome.status !== "removed"),
    (result) => describeStory(result).id
  )
}

/** What the other runs say about the components. */
export interface ComponentNews {
  /** The components with a change that someone still has to look at. */
  inReview: ReadonlySet<string>
  /** When a change to each component was last approved. */
  changeDates: ReadonlyMap<string, string>
}

/** Describes every component of the run that shows the project as it is now. */
export async function listComponents(
  latest: RunRecord,
  { inReview, changeDates }: ComponentNews,
  findPicture: FindPicture
): Promise<ComponentSummary[]> {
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

export interface ComponentHistory {
  /** The newest review that still waits for a decision about it. */
  openChange: ComponentDetails["openChange"]
  changedAt: string | null
  /** The approved changes to it, the newest first. */
  approved: readonly ApprovedChange[]
}

/** Returns null when the run doesn't have the component. */
export async function describeComponent(
  latest: RunRecord,
  id: string,
  { openChange, changedAt, approved }: ComponentHistory,
  findPicture: FindPicture
): Promise<ComponentDetails | null> {
  const results = groupByComponent(latest)[id]

  if (!results) {
    return null
  }

  const [summary, stories] = await Promise.all([
    summarizeComponent({ id, results, latest, isInReview: openChange !== null, changedAt, findPicture }),
    describeStories(latest, results, findPicture)
  ])

  return { ...summary, modes: describeModes(latest), stories, versions: approved.map(describeVersion), openChange }
}

function describeVersion({ run, at, shot }: ApprovedChange): ComponentVersion {
  return {
    id: run.id,
    title: titleOf(run),
    author: run.author && describePerson(run.author),
    approvedAt: at,
    shot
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
