import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { SlicedRun } from "../../contracts/slicedRun.ts"
import { gather, headOf, readSlices } from "../../slicedRun.ts"
import type { ApprovedChange } from "../briefStore.ts"
import type { ComponentDetails, ComponentStory, ComponentSummary, ComponentVersion, Picture } from "../model.ts"
import { findApprovedImage, findApprovedPicture } from "./approvedPicture.ts"
import { listStories } from "./describeChanges.ts"
import { describePerson } from "./describePerson.ts"
import { gatherModes } from "./describeProjectModes.ts"
import { titleOf } from "./describeRun.ts"
import { describeStory } from "./describeStory.ts"
import { countOpenIssues } from "./findOpenViolations.ts"
import type { FindPicture } from "./pictures.ts"

/** Looks up what the other runs say about this many components at once. */
const COMPONENTS_AT_ONCE = 500

/** What the other runs say about the components. */
export interface ComponentNews {
  /** The components with a change that someone still has to look at. */
  inReview: ReadonlySet<string>
  /** Finds when a change to each of these components was last approved. */
  findChangeDates(this: void, componentIds: readonly string[]): Promise<ReadonlyMap<string, string>>
}

/** What a run says about one component. */
interface FoundComponent {
  id: string
  name: string
  kind: string
  storyCount: number
  issueCount: number
  hasFlakyStory: boolean
  /** The result to show the component with. */
  pictured: StoryResult
}

/** Describes every component of the run that shows the project as it is now. */
export async function* listComponents(
  latest: SlicedRun,
  { inReview, findChangeDates }: ComponentNews,
  findPicture: FindPicture
): AsyncGenerator<ComponentSummary, void> {
  const head = headOf(latest)

  for await (const found of inGroups(findComponents(latest), COMPONENTS_AT_ONCE)) {
    const changeDates = await findChangeDates(found.map(({ id }) => id))

    yield* await Promise.all(
      found.map((component) =>
        summarizeComponent(
          head,
          component,
          { isInReview: inReview.has(component.id), changedAt: changeDates.get(component.id) ?? null },
          findPicture
        )
      )
    )
  }
}

async function* inGroups<Item>(items: AsyncIterable<Item>, most: number): AsyncGenerator<readonly Item[], void> {
  let group: Item[] = []

  for await (const item of items) {
    group.push(item)

    if (group.length === most) {
      yield group
      group = []
    }
  }

  if (group.length > 0) {
    yield group
  }
}

/** The stories of a component come one after the other, but not always in one slice. */
async function* findComponents(run: SlicedRun): AsyncGenerator<FoundComponent, void> {
  let found: FoundComponent | null = null

  for await (const [slice] of readSlices(run)) {
    for (const results of listStories(takePresent(slice))) {
      const story = findComponent(slice, results)

      if (found && found.id !== story.id) {
        yield found
        found = null
      }

      found = found ? addStory(found, story) : story
    }
  }

  if (found) {
    yield found
  }
}

/** Leaves out the stories that don't exist anymore. */
const takePresent = ({ results }: Pick<RunRecord, "results">) => ({
  results: results.filter(({ outcome }) => outcome.status !== "removed")
})

function findComponent(run: RunRecord, results: readonly StoryResult[]): FoundComponent {
  const [first] = results
  const { id, component, kind } = describeStory(first!)

  return {
    id,
    name: component,
    kind,
    storyCount: 1,
    issueCount: countOpenIssues(run, results),
    hasFlakyStory: results.some(({ isFlaky }) => isFlaky),
    pictured: results.find((result) => findApprovedImage(result)) ?? first!
  }
}

const addStory = (component: FoundComponent, story: FoundComponent): FoundComponent => ({
  ...component,
  storyCount: component.storyCount + story.storyCount,
  issueCount: component.issueCount + story.issueCount,
  hasFlakyStory: component.hasFlakyStory || story.hasFlakyStory,
  pictured:
    !findApprovedImage(component.pictured) && findApprovedImage(story.pictured) ? story.pictured : component.pictured
})

export interface ComponentHistory {
  /** The newest review that still waits for a decision about it. */
  openChange: ComponentDetails["openChange"]
  changedAt: string | null
  /** The approved changes to it, the newest first. */
  approved: readonly ApprovedChange[]
}

/** Returns null when the run doesn't have the component. */
export async function describeComponent(
  latest: SlicedRun,
  id: string,
  { openChange, changedAt, approved }: ComponentHistory,
  findPicture: FindPicture
): Promise<ComponentDetails | null> {
  const head = headOf(latest)
  const stories: (readonly StoryResult[])[] = []

  for await (const [slice] of readSlices(latest, `${id}--`)) {
    stories.push(...listStories(takePresent(slice)).filter(([first]) => describeStory(first!).id === id))
  }

  const [found, ...others] = stories.map((results) => findComponent(head, results))

  if (!found) {
    return null
  }

  const [summary, modes, described] = await Promise.all([
    summarizeComponent(
      head,
      others.reduce(addStory, found),
      { isInReview: openChange !== null, changedAt },
      findPicture
    ),
    gather(latest, gatherModes(head)),
    Promise.all(stories.map((results) => describeComponentStory(head, results, findPicture)))
  ])

  return { ...summary, modes: [...modes], stories: described, versions: approved.map(describeVersion), openChange }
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

async function summarizeComponent(
  run: RunRecord,
  { pictured, ...found }: FoundComponent,
  news: Pick<ComponentSummary, "changedAt" | "isInReview">,
  findPicture: FindPicture
): Promise<ComponentSummary> {
  return { ...found, picture: await findApprovedPicture(run, pictured, findPicture), owner: null, ...news }
}

async function describeComponentStory(
  run: RunRecord,
  modes: readonly StoryResult[],
  findPicture: FindPicture
): Promise<ComponentStory> {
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
}
