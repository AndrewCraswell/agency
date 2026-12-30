import { isEmptyObject, omit } from "es-toolkit"
import type { ObjectStore } from "../contracts/objectStore.ts"
import type { BeforeReview, OwnDecisions, RunRecord, StoryResult } from "../contracts/runRecord.ts"
import type { SavedSlices, SlicedRun } from "../contracts/slicedRun.ts"
import { hashBytes } from "../hash.ts"
import { findComponentId } from "../review/findComponentId.ts"
import { gatherSettled, isSettled } from "../settledStories.ts"
import { groupStories, headOf, joinSlices, takeSlice } from "../slicedRun.ts"
import { mapAhead, pagesIn, type PageRef } from "./pageTree.ts"

/** A page ends after this many results, once a component says so. */
const FEW_RESULTS = 250
const MOST_RESULTS = 500

/** A story with many accessibility issues can have as much text as a hundred others. */
const MOST_CHARACTERS = 500_000

/** One component out of this many starts a page. */
const COMPONENTS_FOR_ONE_START = 4

/** A run with this few pages stays in memory once it's read, because a decision reads it several times. */
const MOST_KEPT = 12

/**
 * What a run's own file has. It stays small, because the results are on pages: those that someone can decide about in one
 * list, and those of settled stories in another one. A decision only reads the first list, and most runs share most pages of
 * the second.
 */
export interface SavedRun {
  /** The run without its results. */
  head: RunRecord
  changes: PageRef | null
  settled: PageRef | null
  /** A page with a few settled results that show what the others are like. */
  examples: string | null
  settledIssueCount: number
}

/** Some results of a run, and everything about them that isn't the same for the whole run. */
interface Page extends Pick<RunRecord, "missingPictures" | "pictureSizes"> {
  results: readonly (Omit<StoryResult, "durationMs"> & Partial<Pick<StoryResult, "durationMs">>)[]
  /** What each person decided about the results on this page, by their account. */
  decisions?: Readonly<Record<string, Readonly<Record<string, OwnDecisions>>>>
  before?: Pick<BeforeReview, "results" | "unowned"> & { decisions?: Readonly<Record<string, OwnDecisions>> }
}

type ListName = "changes" | "settled"

/** Pages are in the order of the results' keys, which isn't always that of the story IDs. */
const nameOf = ({ storyId }: Pick<StoryResult, "storyId">) => `${storyId}/`

/** Saves the pages of a run. Its results have to come in the order of their keys. Whoever calls this saves the run itself. */
export async function saveRunPages(
  objects: ObjectStore,
  head: RunRecord,
  slices: AsyncIterable<RunRecord> | Iterable<RunRecord>
): Promise<SavedRun> {
  const pages = pagesIn(objects)
  const lists = { changes: pages.startList(), settled: pages.startList() }
  const summary = gatherSettled()
  /** What the run says about each of the settled results that the summary keeps. */
  const slicesOf = new WeakMap<StoryResult, RunRecord>()

  function summarize(slice: RunRecord): void {
    for (const story of groupStories(slice)) {
      story.forEach((result) => slicesOf.set(result, slice))
      summary.add(story)
    }
  }

  const written = mapAhead(cutPages(head, slices), async ({ list, slice }) => {
    if (list === "settled") {
      summarize(slice)
    }

    return { list, page: await writePage(pages, slice, list) }
  })

  for await (const { list, page } of written) {
    await lists[list].add(page)
  }

  const { examples, issueCount } = summary.finish()

  const [changes, settled, exampleHash] = await Promise.all([
    lists.changes.finish(),
    lists.settled.finish(),
    examples.length === 0
      ? null
      : pages.write(
          toPage(
            joinSlices(
              head,
              examples.map((result) => takeSlice(slicesOf.get(result)!, [result]))
            )
          )
        )
  ])

  return { head, changes, settled, examples: exampleHash, settledIssueCount: issueCount }
}

interface CutPage {
  list: ListName
  slice: RunRecord
}

/** Divides a run into pages. All results of a story are on the same one. */
async function* cutPages(
  head: RunRecord,
  slices: AsyncIterable<RunRecord> | Iterable<RunRecord>
): AsyncGenerator<CutPage, void> {
  const open = { changes: startPage(), settled: startPage() }

  for await (const slice of slices) {
    for (const story of groupStories(slice)) {
      const list = isSettled(story) ? "settled" : "changes"
      const component = findComponentId(story[0]!.storyId)

      if (isPageOver(open[list], component)) {
        yield { list, slice: joinSlices(head, open[list].parts) }
        open[list] = startPage()
      }

      const page = open[list]
      page.parts.push(takeSlice(slice, story))
      page.count += story.length
      page.characters += JSON.stringify(story).length
      page.component = component
    }
  }

  for (const list of ["changes", "settled"] as const) {
    if (open[list].parts.length > 0) {
      yield { list, slice: joinSlices(head, open[list].parts) }
    }
  }
}

interface OpenPage {
  parts: RunRecord[]
  count: number
  characters: number
  component: string | null
}

const startPage = (): OpenPage => ({ parts: [], count: 0, characters: 0, component: null })

/**
 * Lets the names of the components say where a page starts. Otherwise, one more story would move the results on all pages
 * behind it, and no two runs would share them.
 */
function isPageOver({ characters, component, count }: OpenPage, next: string): boolean {
  return (
    count >= MOST_RESULTS ||
    characters >= MOST_CHARACTERS ||
    (count >= FEW_RESULTS && next !== component && startsPage(next))
  )
}

const startsPage = (component: string) =>
  Number.parseInt(hashBytes(component).slice(0, 8), 16) % COMPONENTS_FOR_ONE_START === 0

async function writePage(pages: ReturnType<typeof pagesIn>, slice: RunRecord, list: ListName): Promise<PageRef> {
  const { results, ...rest } = toPage(slice)
  const first = nameOf(slice.results[0]!)

  return list === "settled"
    ? {
        hash: await pages.write({ ...rest, results: results.map((result) => omit(result, ["durationMs"])) }),
        first,
        times: slice.results.map(({ durationMs }) => durationMs)
      }
    : { hash: await pages.write({ ...rest, results }), first }
}

/** Leaves out what the run's own file says. */
function toPage({ answers = [], beforeReview, missingPictures, pictureSizes, results }: RunRecord): Page {
  const decided = answers.flatMap(({ decisions, personId }) =>
    isEmptyObject(decisions) ? [] : [[personId, decisions] as const]
  )

  const before = beforeReview && {
    results: beforeReview.results,
    ...(beforeReview.unowned && { unowned: beforeReview.unowned }),
    ...(beforeReview.answer && { decisions: beforeReview.answer.decisions })
  }

  return {
    results,
    ...(pictureSizes && { pictureSizes }),
    ...(missingPictures?.length && { missingPictures }),
    ...(decided.length > 0 && { decisions: Object.fromEntries(decided) }),
    ...(before && Object.values(before).some((byKey) => !isEmptyObject(byKey)) && { before })
  }
}

/** Makes a slice of the run again. */
function toSlice(head: RunRecord, page: Page, times: readonly number[] = []): RunRecord {
  const { answers, beforeReview, missingPictures, pictureSizes } = head

  return {
    ...head,
    results: page.results.map((result, index) => ({ ...result, durationMs: result.durationMs ?? times[index] ?? 0 })),
    ...(pictureSizes && { pictureSizes: page.pictureSizes ?? {} }),
    ...(missingPictures && { missingPictures: page.missingPictures ?? [] }),
    ...(answers && {
      answers: answers.map((answer) => ({ ...answer, decisions: page.decisions?.[answer.personId] ?? {} }))
    }),
    ...(beforeReview && {
      beforeReview: {
        ...beforeReview,
        results: page.before?.results ?? {},
        ...(beforeReview.unowned && { unowned: page.before?.unowned ?? {} }),
        ...(beforeReview.answer && {
          answer: { ...beforeReview.answer, decisions: page.before?.decisions ?? {} }
        })
      }
    })
  }
}

export interface OpenedRun {
  slices: SavedSlices
  /** Saves the pages that a change to this run makes different. Whoever calls this saves the run itself. */
  saveChange(this: void, changed: SlicedRun): Promise<SavedRun>
}

/** Opens a saved run. A list of runs doesn't keep the pages of each one. */
export function openSavedRun(
  objects: ObjectStore,
  { head, changes, settled, examples, settledIssueCount }: SavedRun,
  { mostKept = MOST_KEPT } = {}
): OpenedRun {
  const pages = pagesIn(objects)
  const kept = new Map<string, RunRecord>()

  async function readPage({ hash, times }: Pick<PageRef, "hash" | "times">): Promise<RunRecord> {
    const slice = kept.get(hash) ?? toSlice(head, await pages.read<Page>(hash), times)

    if (kept.size < mostKept) {
      kept.set(hash, slice)
    }

    return slice
  }

  /** Lists the pages that have these stories, and the ones that would have them. */
  function listNamed(storyIds: ReadonlySet<string>): AsyncIterable<PageRef> {
    const names = [...storyIds].map((storyId) => nameOf({ storyId }))

    return pages.list(settled, (first, end) => names.some((name) => name >= first && (end === null || name < end)))
  }

  async function* readExamples(storyIds: ReadonlySet<string>): AsyncGenerator<RunRecord, void> {
    if (examples !== null) {
      const slice = await readPage({ hash: examples })
      const others = slice.results.filter(({ storyId }) => !storyIds.has(storyId))

      yield others.length === slice.results.length ? slice : takeSlice(slice, others)
    }
  }

  const slices: SavedSlices = {
    head,
    read(start = "") {
      const isWanted = (first: string, end: string | null) =>
        (end === null || end > start) && (first <= start || first.startsWith(start))

      return mergeSlices(
        head,
        mapAhead(pages.list(changes, isWanted), readPage),
        mapAhead(pages.list(settled, isWanted), readPage)
      )
    },
    async *readChanges(storyIds = new Set()) {
      const changed = mapAhead(pages.list(changes), readPage)

      yield* storyIds.size > 0 ? mergeSlices(head, changed, mapAhead(listNamed(storyIds), readPage)) : changed
      yield* readExamples(storyIds)
    },
    countSettledIssues: () => settledIssueCount
  }

  return {
    slices,
    async saveChange(changed) {
      async function changePage(page: PageRef, list: ListName): Promise<PageRef> {
        const slice = await readPage(page)
        const after = changed.change(slice)

        return after === slice ? page : writePage(pages, after, list)
      }

      async function changeList(root: PageRef | null, name: ListName, named?: ReadonlySet<string>) {
        const list = pages.startList()

        const saved = mapAhead(pages.list(root), async (page) =>
          named && !named.has(page.hash) ? page : changePage(page, name)
        )

        for await (const page of saved) {
          await list.add(page)
        }

        return list.finish()
      }

      const { storyIds } = changed
      const named = new Set<string>()

      if (storyIds?.size) {
        for await (const { hash } of listNamed(storyIds)) {
          named.add(hash)
        }
      }

      return {
        head: headOf(changed),
        changes: await changeList(changes, "changes"),
        settled: named.size > 0 ? await changeList(settled, "settled", named) : settled,
        examples:
          named.size > 0 && examples !== null
            ? await pages.write(toPage(changed.change(await readPage({ hash: examples }))))
            : examples,
        settledIssueCount
      }
    }
  }
}

/** Reads two lists as one, in the order of the keys. */
async function* mergeSlices(
  head: RunRecord,
  one: AsyncGenerator<RunRecord, void>,
  other: AsyncGenerator<RunRecord, void>
): AsyncGenerator<RunRecord, void> {
  try {
    let first = await readNext(one)
    let second = await readNext(other)

    while (first && second) {
      const end = [first, second].map(lastNameIn).toSorted(compareNames)[0]!
      const [firstPart, firstRest] = splitSlice(first, end)
      const [secondPart, secondRest] = splitSlice(second, end)

      yield joinSorted(head, [firstPart, secondPart])
      first = firstRest ?? (await readNext(one))
      second = secondRest ?? (await readNext(other))
    }

    const left = first ?? second

    if (left) {
      yield left
    }

    yield* first ? one : other
  } finally {
    await Promise.all([one.return(), other.return()])
  }
}

const readNext = async (slices: AsyncGenerator<RunRecord, void>) => (await slices.next()).value ?? null

const lastNameIn = ({ results }: RunRecord) => nameOf(results.at(-1)!)

const compareNames = (one: string, other: string) => {
  if (one === other) {
    return 0
  }

  return one < other ? -1 : 1
}

type Part = RunRecord | null

/** Divides a slice into the stories up to this one, and the others. */
function splitSlice(slice: RunRecord, end: string): [upToEnd: Part, others: Part] {
  const index = slice.results.findIndex((result) => nameOf(result) > end)

  if (index === -1) {
    return [slice, null]
  }

  return index === 0
    ? [null, slice]
    : [takeSlice(slice, slice.results.slice(0, index)), takeSlice(slice, slice.results.slice(index))]
}

function joinSorted(head: RunRecord, parts: readonly Part[]): RunRecord {
  const found = parts.filter((part) => part !== null)
  const [first] = found

  if (first && found.length === 1) {
    return first
  }

  const joined = joinSlices(head, found)

  return { ...joined, results: joined.results.toSorted((a, b) => compareNames(a.key, b.key)) }
}
