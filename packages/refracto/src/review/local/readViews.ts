import { pick } from "es-toolkit"
import type { LinePage, RunSums } from "../../contracts/runLines.ts"
import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { SavedSlices, SlicedRun } from "../../contracts/slicedRun.ts"
import { hasNewFailure } from "../../engine/gate.ts"
import { groupStories, takeSlice } from "../../slicedRun.ts"
import type { RunView } from "../briefStore.ts"
import { findComponentId } from "../findComponentId.ts"
import { keepBest, type Compare } from "../keepBest.ts"
import { gatherSamples, SAMPLE_SIZE } from "./gatherSamples.ts"
import { countRun, knowStates } from "./storyStates.ts"

const PREVIEW_SIZE = 4

/** What is decided in a run, and the stories to show of it. */
export interface FoundView extends Omit<RunView, "preview"> {
  preview: readonly (readonly StoryResult[])[]
}

/** Finds something in the lines of a run while they pass by. It can ask for a few stories. */
export interface LineGatherer {
  add(this: void, page: LinePage): void
  listStoryIds(this: void): readonly string[]
}

interface FoundViews {
  sums: RunSums
  /** In the order of the views. */
  views: readonly FoundView[]
  /** Finds a story that a gatherer has asked for, as it is saved. */
  findStory(this: void, storyId: string): RunRecord | null
}

/**
 * Counts what is decided in several views of the same saved run, such as those of its reviewers, and picks what a list shows
 * of each. It reads the lines once, and then only the few stories to show.
 */
export async function readViews(
  saved: SavedSlices,
  runs: readonly SlicedRun[],
  gatherers: readonly LineGatherer[] = []
): Promise<FoundViews> {
  const sums = await saved.lines.readSums()

  const found = runs.map((run) => {
    const view = pick(countRun(run, sums.stories), ["counts", "isHeldBack", "storyCount"])

    return { run, view, changes: view.counts.changed > 0 ? pickChanges(run) : null, samples: gatherSamples() }
  })

  const readers = [...found.flatMap(({ changes }) => changes ?? []), ...gatherers]

  if (readers.length > 0) {
    for await (const { page } of saved.lines.readPages(({ stories }) => stories.length)) {
      readers.forEach(({ add }) => add(page))
    }
  }

  const stories = await readStories(saved, new Set(readers.flatMap(({ listStoryIds }) => listStoryIds())))
  const unchanged = found.filter(({ changes }) => changes === null)

  if (unchanged.length > 0) {
    for await (const slice of saved.readChanges()) {
      unchanged.forEach(({ run, samples }) => samples.add(run.change(slice)))
    }
  }

  return {
    sums,
    views: found.map(({ changes, run, samples, view }) => ({
      ...view,
      preview: changes
        ? changes.listStoryIds().map((storyId) => run.change(stories.get(storyId)!).results)
        : samples
            .finish()
            .slice(0, SAMPLE_SIZE)
            .map((result) => [result])
    })),
    findStory: (storyId) => stories.get(storyId) ?? null
  }
}

/** Keeps only the stories themselves, because a slice has many others. */
async function readStories(saved: SavedSlices, storyIds: ReadonlySet<string>): Promise<ReadonlyMap<string, RunRecord>> {
  const found = new Map<string, RunRecord>()

  if (storyIds.size > 0) {
    for await (const slice of saved.readStories(storyIds)) {
      groupStories(slice)
        .filter(([first]) => storyIds.has(first!.storyId))
        .forEach((story) => found.set(story[0]!.storyId, takeSlice(slice, story)))
    }
  }

  return found
}

interface RankedStory {
  storyId: string
  size: number
  isDecided: boolean
  hasFailed: boolean
  isRepeat: boolean
  index: number
}

const compareStories: Compare<RankedStory> = (one, other) =>
  Number(one.isDecided) - Number(other.isDecided) ||
  Number(one.hasFailed) - Number(other.hasFailed) ||
  Number(one.isRepeat) - Number(other.isRepeat) ||
  other.size - one.size ||
  one.index - other.index

/**
 * Picks the stories that show best what a run changed: the ones without a decision, one for each component before a
 * second one of the same, and the largest change first. A story that failed isn't finished, so it comes last.
 */
function pickChanges(run: SlicedRun): LineGatherer {
  const { add, best } = keepBest(PREVIEW_SIZE, compareStories)
  /** The largest change of the component that passes by. The stories of a component come one after the other. */
  let largest: { component: string; ranked: RankedStory } | null = null
  let index = 0

  function rank(ranked: RankedStory): void {
    const component = findComponentId(ranked.storyId)

    if (largest?.component === component && largest.ranked.size >= ranked.size) {
      add({ ...ranked, isRepeat: true })

      return
    }

    if (largest) {
      add({ ...largest.ranked, isRepeat: largest.component === component })
    }

    largest = { component, ranked }
  }

  return {
    add({ kinds, lines }) {
      const { find, slice } = knowStates(run, kinds)

      for (const { id, shots, size } of lines) {
        const places = shots.map(([, place]) => place)
        const changed = find(places).shots.filter(({ isChange }) => isChange)

        if (changed.length > 0) {
          rank({
            storyId: id,
            size,
            isDecided: changed.every(({ verdict }) => verdict !== null),
            hasFailed: places.some((place) => hasNewFailure(slice.results[place]!)),
            isRepeat: false,
            index
          })

          index += 1
        }
      }
    },
    listStoryIds() {
      if (largest) {
        add(largest.ranked)
        largest = null
      }

      return best.map(({ storyId }) => storyId)
    }
  }
}
