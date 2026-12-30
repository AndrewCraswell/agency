import { isEqual, sumBy, uniq } from "es-toolkit"
import { collect } from "./collect.ts"
import type { BeforeReview, RunAnswer, RunRecord, StoryResult } from "./contracts/runRecord.ts"
import type { SavedSlices, SlicedRun } from "./contracts/slicedRun.ts"
import { linesInMemory } from "./linesInMemory.ts"
import { listPictures } from "./listPictures.ts"
import { countSettled } from "./review/local/findOpenViolations.ts"
import { isSettled } from "./settledStories.ts"

/** Something about a slice that several steps need, so that it's only worked out once while the slice is in memory. */
export function perSlice<Value, Slice extends object = RunRecord>(
  find: (saved: Slice) => Value
): (saved: Slice) => Value {
  const known = new WeakMap<Slice, { value: Value }>()

  return (saved) => {
    const found = known.get(saved) ?? { value: find(saved) }
    known.set(saved, found)

    return found.value
  }
}

/** Starts from what is saved. */
export const openSlices = (saved: SavedSlices): SlicedRun => ({ saved, change: (slice) => slice })

/** For a run that is read as a whole each time. Every story counts as named, so none of them needs a stand-in. */
export const readsAll = (
  read: () => AsyncIterable<RunRecord>,
  head: RunRecord
): Omit<SavedSlices, "countSettledIssues" | "head"> => ({
  read,
  readChanges: read,
  readExamples: read,
  readStories: read,
  readAlike: read,
  readKinds: async () => head,
  lines: linesInMemory(head, read)
})

/** Makes one slice of a run that is in memory anyway. */
export function sliceRun(run: RunRecord): SlicedRun {
  async function* read() {
    yield run
  }

  const head = takeSlice(run, [])

  return openSlices({
    head,
    ...readsAll(read, head),
    countSettledIssues: () => sumBy(groupStories(run).filter(isSettled), countSettled)
  })
}

/** Groups results by story. Those of a story come one after the other. */
export function groupStories({ results }: Pick<RunRecord, "results">): StoryResult[][] {
  const stories: StoryResult[][] = []

  for (const result of results) {
    const last = stories.at(-1)

    if (last?.[0]?.storyId === result.storyId) {
      last.push(result)
    } else {
      stories.push([result])
    }
  }

  return stories
}

/** Leaves only these results in a run, with their pictures and what people decided about them. */
export function takeSlice(run: RunRecord, results: readonly StoryResult[]): RunRecord {
  const { answers, beforeReview, missingPictures, pictureSizes } = run
  const keys = results.map(({ key }) => key)
  const pictures = uniq(results.flatMap(listPictures))

  return {
    ...run,
    results,
    ...(pictureSizes && { pictureSizes: takeKeys(pictureSizes, pictures) }),
    ...(missingPictures && { missingPictures: pictures.filter((hash) => findMissing(run).has(hash)) }),
    ...(answers && { answers: answers.map((answer) => takeAnswer(answer, keys)) }),
    ...(beforeReview && { beforeReview: takeBefore(beforeReview, keys) })
  }
}

/** Someone can take many small slices of a large run, so this doesn't look at the whole run for each of them. */
const findMissing = perSlice(({ missingPictures }) => new Set(missingPictures))

const takeKeys = <Value>(byKey: Readonly<Record<string, Value>>, keys: readonly string[]): Record<string, Value> =>
  Object.fromEntries(keys.flatMap((key) => (Object.hasOwn(byKey, key) ? [[key, byKey[key]!] as const] : [])))

const takeAnswer = (answer: RunAnswer, keys: readonly string[]): RunAnswer => ({
  ...answer,
  decisions: takeKeys(answer.decisions, keys)
})

const takeBefore = (before: BeforeReview, keys: readonly string[]): BeforeReview => ({
  ...before,
  results: takeKeys(before.results, keys),
  ...(before.answer && { answer: takeAnswer(before.answer, keys) }),
  ...(before.unowned && { unowned: takeKeys(before.unowned, keys) })
})

/** Puts a run together that fits into memory. */
export async function joinRun(run: SlicedRun): Promise<RunRecord> {
  const slices = (await collect(run.saved.read())).map((saved) => run.change(saved))
  const [first] = slices

  if (first && slices.length === 1) {
    return first
  }

  return joinSlices(headOf(run), slices)
}

/** Makes one slice of several. `whole` is the run without results. */
export function joinSlices(whole: RunRecord, slices: readonly RunRecord[]): RunRecord {
  const { answers, beforeReview, missingPictures, pictureSizes, ...head } = whole

  return {
    ...head,
    results: slices.flatMap(({ results }) => results),
    ...(pictureSizes && { pictureSizes: joinKeys(slices, (slice) => slice.pictureSizes) }),
    ...(missingPictures && {
      missingPictures: uniq(slices.flatMap((slice) => slice.missingPictures ?? []))
    }),
    ...(answers && {
      answers: answers.map((answer, index) => ({
        ...answer,
        decisions: joinKeys(slices, (slice) => slice.answers?.[index]?.decisions)
      }))
    }),
    ...(beforeReview && { beforeReview: joinBefore(beforeReview, slices) })
  }
}

const joinBefore = (before: BeforeReview, slices: readonly RunRecord[]): BeforeReview => ({
  ...before,
  results: joinKeys(slices, ({ beforeReview }) => beforeReview?.results),
  ...(before.answer && {
    answer: { ...before.answer, decisions: joinKeys(slices, ({ beforeReview }) => beforeReview?.answer?.decisions) }
  }),
  ...(before.unowned && { unowned: joinKeys(slices, ({ beforeReview }) => beforeReview?.unowned) })
})

const joinKeys = <Value>(
  slices: readonly RunRecord[],
  find: (slice: RunRecord) => Readonly<Record<string, Value>> | undefined
): Record<string, Value> => Object.fromEntries(slices.flatMap((slice) => Object.entries(find(slice) ?? {})))

/** What the run says apart from its results. */
export const headOf = ({ saved, change }: SlicedRun): RunRecord => change(saved.head)

/**
 * Changes each slice once someone reads it. `change` also gets the slice as it was saved. It has to change what isn't about
 * single results in every slice in the same way, and also in the one without results.
 */
export const changeSlices = (run: SlicedRun, change: (slice: RunRecord, saved: RunRecord) => RunRecord): SlicedRun => ({
  ...run,
  change: perSlice((saved) => change(run.change(saved), saved))
})

/** Says which stories a change is about. All others only change together with every result of the same kind. */
export const naming = (run: SlicedRun, storyIds: Iterable<string>): SlicedRun => ({
  ...run,
  storyIds: new Set([...(run.storyIds ?? []), ...storyIds])
})

/** Reads each slice as it is now, together with how it was saved. */
export async function* readSlices(run: SlicedRun, start?: string): AsyncIterable<ChangedSlice> {
  yield* changeEach(run, run.saved.read(start))
}

/** Does the same with what someone can decide about, and with a few settled stories that show what the others are like. */
export async function* readChanges(run: SlicedRun): AsyncIterable<ChangedSlice> {
  yield* changeEach(run, run.saved.readChanges())
}

/** Reads only the slices with the stories that the run names. */
export async function* readNamed(run: SlicedRun): AsyncIterable<ChangedSlice> {
  yield* changeEach(run, run.saved.readStories(namedIn(run)))
}

/**
 * Reads the stories that the run names, and one result of each other kind. That is enough to find out whether something is
 * true for any result, or for all of them, without reading a large run.
 */
export async function* readKinds(run: SlicedRun): AsyncIterable<ChangedSlice> {
  yield* readNamed(run)
  const others = await run.saved.readKinds(namedIn(run))
  yield [run.change(others), others]
}

/** Reads the slices with results that are different in these two states of the same saved run. */
export async function* readDifferences(run: SlicedRun, other: SlicedRun): AsyncIterable<ChangedSlice> {
  const kinds = await run.saved.readKinds(namedIn(run))
  const others = other.change(kinds).results

  const keys = run
    .change(kinds)
    .results.flatMap((result, index) => (isEqual(result, others[index]) ? [] : [result.key]))

  yield* changeEach(run, run.saved.readAlike(new Set(keys), namedIn(run)))
}

type ChangedSlice = readonly [slice: RunRecord, saved: RunRecord]

async function* changeEach({ change }: SlicedRun, slices: AsyncIterable<RunRecord>): AsyncIterable<ChangedSlice> {
  for await (const saved of slices) {
    yield [change(saved), saved]
  }
}

const NO_STORIES: ReadonlySet<string> = new Set()
const namedIn = ({ storyIds = NO_STORIES }: SlicedRun) => storyIds

/** Works something out while the slices of a run pass by. */
export interface Gatherer<Found> {
  add(this: void, slice: RunRecord): void
  finish(this: void): Found
}

/** Reads a run once for something that depends on all of its results. */
export async function gather<Found>(run: SlicedRun, gatherer: Gatherer<Found>): Promise<Found> {
  await gatherAll(run, [gatherer])

  return gatherer.finish()
}

/** Reads a run once for several gatherers. They can finish afterwards. */
export async function gatherAll(run: SlicedRun, gatherers: readonly Pick<Gatherer<unknown>, "add">[]): Promise<void> {
  for await (const [slice] of readSlices(run)) {
    gatherers.forEach(({ add }) => add(slice))
  }
}

/** Does the same for what doesn't need every settled story, such as a list of what to decide. */
export async function gatherChanges(
  run: SlicedRun,
  gatherers: readonly Pick<Gatherer<unknown>, "add">[]
): Promise<void> {
  for await (const [slice] of readChanges(run)) {
    gatherers.forEach(({ add }) => add(slice))
  }
}

/** Lets a gatherer see the slices with a change. */
export const seeing = <Found>(
  change: (slice: RunRecord) => RunRecord,
  { add, finish }: Gatherer<Found>
): Gatherer<Found> => ({ add: (slice) => add(change(slice)), finish })

/**
 * Whether this is true for any slice, where the results that the run doesn't name have one that stands for all of the same
 * kind. It can only ask what a `ResultKind` knows.
 */
export async function someSlice(
  run: SlicedRun,
  matches: (slice: RunRecord, saved: RunRecord) => boolean
): Promise<boolean> {
  for await (const [slice, saved] of readKinds(run)) {
    if (matches(slice, saved)) {
      return true
    }
  }

  return false
}

export const everySlice = async (
  run: SlicedRun,
  matches: (slice: RunRecord, saved: RunRecord) => boolean
): Promise<boolean> => !(await someSlice(run, (slice, saved) => !matches(slice, saved)))
