import { collect } from "./collect.ts"
import type { BeforeReview, RunAnswer, RunRecord, StoryResult } from "./contracts/runRecord.ts"
import type { SavedSlices, SlicedRun } from "./contracts/slicedRun.ts"

/** Something about a slice that several steps need, so that it's only worked out once while the slice is in memory. */
export function perSlice<Value>(find: (saved: RunRecord) => Value): (saved: RunRecord) => Value {
  const known = new WeakMap<RunRecord, { value: Value }>()

  return (saved) => {
    const found = known.get(saved) ?? { value: find(saved) }
    known.set(saved, found)

    return found.value
  }
}

/** Starts from what is saved. */
export const openSlices = (saved: SavedSlices): SlicedRun => ({ saved, change: (slice) => slice })

/** Makes one slice of a run that is in memory anyway. */
export const sliceRun = (run: RunRecord): SlicedRun =>
  openSlices({
    head: takeSlice(run, []),
    async *read() {
      yield run
    }
  })

/** Leaves only these results in a run, and what people decided about them. */
export function takeSlice(run: RunRecord, results: readonly StoryResult[]): RunRecord {
  const { answers, beforeReview } = run
  const keys = new Set(results.map(({ key }) => key))

  return {
    ...run,
    results,
    ...(answers && { answers: answers.map((answer) => takeAnswer(answer, keys)) }),
    ...(beforeReview && { beforeReview: takeBefore(beforeReview, keys) })
  }
}

const takeKeys = <Value>(byKey: Readonly<Record<string, Value>>, keys: ReadonlySet<string>): Record<string, Value> =>
  Object.fromEntries(Object.entries(byKey).filter(([key]) => keys.has(key)))

const takeAnswer = (answer: RunAnswer, keys: ReadonlySet<string>): RunAnswer => ({
  ...answer,
  decisions: takeKeys(answer.decisions, keys)
})

const takeBefore = (before: BeforeReview, keys: ReadonlySet<string>): BeforeReview => ({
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

  const { answers, beforeReview, ...head } = headOf(run)

  return {
    ...head,
    results: slices.flatMap(({ results }) => results),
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
  saved: run.saved,
  change: perSlice((saved) => change(run.change(saved), saved))
})

/** Reads each slice as it is now, together with how it was saved. */
export async function* readSlices(run: SlicedRun): AsyncIterable<readonly [slice: RunRecord, saved: RunRecord]> {
  for await (const saved of run.saved.read()) {
    yield [run.change(saved), saved]
  }
}

/** Whether this is true for any slice. It reads no further than it has to. */
export async function someSlice(
  run: SlicedRun,
  matches: (slice: RunRecord, saved: RunRecord) => boolean
): Promise<boolean> {
  for await (const [slice, saved] of readSlices(run)) {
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
