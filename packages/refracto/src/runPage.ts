import { isEmptyObject, isEqual } from "es-toolkit"
import type { ResultKind } from "./contracts/runLines.ts"
import type { BeforeReview, OwnDecisions, RunAnswer, RunRecord, StoryResult } from "./contracts/runRecord.ts"
import { findKind, MISSING, nameKind, toStandIn } from "./resultKind.ts"
import { listUnownedApprovals } from "./unownedApprovals.ts"

type OwnByKey = Readonly<Record<string, OwnDecisions>>

/** Some results of a run, and everything about them that isn't the same for the whole run. */
export interface RunPage extends Pick<RunRecord, "missingPictures" | "pictureSizes"> {
  results: readonly (Omit<StoryResult, "durationMs"> & Partial<Pick<StoryResult, "durationMs">>)[]
  /** What each person decided about the results on this page, by their account. */
  decisions?: Readonly<Record<string, OwnByKey>>
  /** How the results were before a review. Left out while that review hasn't changed anything on this page. */
  before?: Pick<BeforeReview, "results" | "unowned"> & {
    /** The number of the review. After a later one, this no longer counts. */
    review: number
    decisions?: OwnByKey
  }
}

/** What a page needs to become a slice of its run again. */
export interface PageOwner {
  /** The run without its results. */
  head: RunRecord
  /** Counts up with each review that someone can take back. */
  review: number
}

/** Leaves out what the run itself says. */
export function toPage(slice: RunRecord, review: number): RunPage {
  const { answers = [], beforeReview, missingPictures, pictureSizes, results } = slice

  const decided = answers.flatMap(({ decisions, personId }) =>
    isEmptyObject(decisions) ? [] : [[personId, decisions] as const]
  )

  return {
    results,
    ...(pictureSizes && { pictureSizes }),
    ...(missingPictures?.length && { missingPictures }),
    ...(decided.length > 0 && { decisions: Object.fromEntries(decided) }),
    ...(beforeReview &&
      !isEqual(beforeReview, assumeBefore(beforeReview, slice)) && {
        before: {
          review,
          results: beforeReview.results,
          ...(beforeReview.unowned && { unowned: beforeReview.unowned }),
          ...(beforeReview.answer && { decisions: beforeReview.answer.decisions })
        }
      })
  }
}

/** Makes a slice of the run again. */
export function toSlice(owner: PageOwner, page: RunPage, times: readonly number[] = []): RunRecord {
  const { answers, beforeReview, missingPictures, pictureSizes } = owner.head

  const slice: RunRecord = {
    ...owner.head,
    results: page.results.map((result, index) => ({ ...result, durationMs: result.durationMs ?? times[index] ?? 0 })),
    ...(pictureSizes && { pictureSizes: page.pictureSizes ?? {} }),
    ...(missingPictures && { missingPictures: page.missingPictures ?? [] }),
    ...(answers && {
      answers: answers.map((answer) => ({ ...answer, decisions: page.decisions?.[answer.personId] ?? {} }))
    })
  }

  if (!beforeReview) {
    return slice
  }

  const { before } = page

  return {
    ...slice,
    beforeReview:
      before?.review === owner.review
        ? {
            ...beforeReview,
            results: before.results,
            ...(beforeReview.unowned && { unowned: before.unowned ?? {} }),
            ...(beforeReview.answer && { answer: { ...beforeReview.answer, decisions: before.decisions ?? {} } })
          }
        : assumeBefore(beforeReview, slice)
  }
}

/**
 * How results were before a review that hasn't changed anything about them: like now. That way, a new review doesn't have to
 * say so on every page of a large run.
 */
function assumeBefore(
  beforeReview: BeforeReview,
  { answers = [], results }: Pick<RunRecord, "answers" | "results">
): BeforeReview {
  const { answer, unowned } = beforeReview

  return {
    ...beforeReview,
    results: {},
    ...(answer && { answer: { ...answer, decisions: findDecisionsOf(answers, answer) } }),
    ...(unowned && { unowned: listUnownedApprovals({ results }, answers) })
  }
}

const findDecisionsOf = (answers: readonly RunAnswer[], { personId }: Pick<RunAnswer, "personId">) =>
  answers.find((answer) => answer.personId === personId)?.decisions ?? {}

/** Finds the kind of each result on a page. This only depends on the page, so it also has what no longer counts. */
export function listKinds({ before, decisions = {}, missingPictures, results }: RunPage): readonly ResultKind[] {
  const missing = new Set(missingPictures)
  const people = Object.entries(decisions)

  return results.map((result) => {
    const { key } = result
    const own = people.flatMap(([personId, byKey]) => (byKey[key] ? [[personId, byKey[key]] as const] : []))

    return findKind(
      { ...result, durationMs: 0 },
      {
        isMissing: (image) => missing.has(image),
        own: own.length > 0 ? Object.fromEntries(own) : undefined,
        before: before && {
          review: before.review,
          ...(before.results[key] && { decisions: before.results[key] }),
          ...(before.decisions?.[key] && { own: before.decisions[key] }),
          ...(before.unowned?.[key] && { unowned: before.unowned[key] })
        }
      }
    )
  })
}

/** The kinds of each story's results on a page. */
export function groupKinds(page: RunPage): ReadonlyMap<string, readonly ResultKind[]> {
  const found = new Map<string, ResultKind[]>()

  listKinds(page).forEach((kind, index) => {
    const { storyId } = page.results[index]!
    const known = found.get(storyId) ?? []
    known.push(kind)
    found.set(storyId, known)
  })

  return found
}

/** Makes a slice of the run with one result for each kind, which stands for all others of that kind. */
export function toStandIns(owner: PageOwner, kinds: readonly ResultKind[]): RunRecord {
  const named = kinds.map((kind) => ({ kind, key: nameKind(kind) }))
  const people = new Set(kinds.flatMap(({ own = {} }) => Object.keys(own)))

  const slice = toSlice(owner, {
    results: kinds.map(toStandIn),
    missingPictures: [MISSING],
    decisions: Object.fromEntries(
      [...people].map((personId) => [
        personId,
        Object.fromEntries(named.flatMap(({ key, kind }) => (kind.own?.[personId] ? [[key, kind.own[personId]]] : [])))
      ])
    )
  })

  const { beforeReview } = slice

  const changed = named.flatMap(({ key, kind: { before } }) =>
    before?.review === owner.review ? [{ key, before }] : []
  )

  if (!beforeReview || changed.length === 0) {
    return slice
  }

  const keys = new Set(changed.map(({ key }) => key))

  /** Says what is known about some of them, and leaves the others as they are. */
  const replace = <Value>(
    assumed: Readonly<Record<string, Value>>,
    find: (before: NonNullable<ResultKind["before"]>) => Value | undefined
  ): Record<string, Value> => {
    const known = changed.flatMap(({ before, key }) => {
      const value = find(before)

      return value === undefined ? [] : [[key, value] as const]
    })

    return Object.fromEntries([...Object.entries(assumed).filter(([key]) => !keys.has(key)), ...known])
  }

  const { answer, results, unowned } = beforeReview

  return {
    ...slice,
    beforeReview: {
      ...beforeReview,
      results: replace(results, ({ decisions }) => decisions),
      ...(answer && { answer: { ...answer, decisions: replace(answer.decisions, ({ own }) => own) } }),
      ...(unowned && { unowned: replace(unowned, (before) => before.unowned) })
    }
  }
}
