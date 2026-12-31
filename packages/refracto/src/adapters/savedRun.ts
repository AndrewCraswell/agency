import { chunk, isEqual, omit, once } from "es-toolkit"
import type { ObjectStore } from "../contracts/objectStore.ts"
import type { LinePage, LineRange, ResultKind, RunLines, StoryLine, Tally } from "../contracts/runLines.ts"
import type { RunRecord, StoryResult } from "../contracts/runRecord.ts"
import type { SavedSlices, SlicedRun } from "../contracts/slicedRun.ts"
import { hashBytes } from "../hash.ts"
import { startLinePage, tallyLines } from "../linePage.ts"
import { mapAhead } from "../mapAhead.ts"
import { forgetEarlier, nameKind } from "../resultKind.ts"
import { findComponentId } from "../review/findComponentId.ts"
import { gatherRunFacts, type RunFacts } from "../review/local/gatherRunFacts.ts"
import { describeLine } from "../review/local/storyLine.ts"
import { groupKinds, listKinds, toPage, toSlice, toStandIns, type PageOwner, type RunPage } from "../runPage.ts"
import { gatherSettled, isSettled } from "../settledStories.ts"
import { groupStories, headOf, joinSlices, perSlice, takeSlice } from "../slicedRun.ts"
import { changeKinds, gatherTally, joinTallies, NO_TALLY, takeOut } from "../storyTally.ts"
import { pagesIn, type IsWanted, type PageRef } from "./pageTree.ts"

export interface PageSizes {
  /** A page ends after this many results, once a component says so. */
  fewResults: number
  mostResults: number
  mostLines: number
}

/** Lines are short, so that a search of a large run only reads a few pages. */
const PAGE_SIZES: PageSizes = { fewResults: 250, mostResults: 500, mostLines: 2000 }

/** A story with many accessibility issues can have as much text as a hundred others. */
const MOST_CHARACTERS = 500_000

/** One component out of this many starts a page. */
const COMPONENTS_FOR_ONE_START = 4

const MOST_COMPONENTS = 1000

/** A run with this few pages stays in memory once it's read, because a decision reads it several times. */
const MOST_KEPT = 12

/**
 * What a run's own file has. It stays small, because the results are on pages: those that someone can decide about in one
 * list, and those of settled stories in another one. Most runs share most pages of the second. Each list says how many
 * stories of each kind it has, so a decision only reads the pages that it changes.
 */
export interface SavedRun extends PageOwner, Pick<RunFacts, "environmentChange"> {
  changes: PageRef | null
  settled: PageRef | null
  /** One line for each story in `changes`, in the same order. */
  lines: PageRef | null
  /** A page with a few settled results that show what the others are like. */
  examples: string | null
  settledIssueCount: number
  /** Every component by name. Only for a project's first pictures. */
  firstComponents: CountedList | null
  /** The components by name with stories that this run took from an earlier one. */
  notCaptured: (CountedList & { since: string }) | null
}

/** A list that isn't in the order of the results. */
interface CountedList {
  pages: PageRef
  count: number
}

type ListName = "changes" | "settled"

type Pages = ReturnType<typeof pagesIn>

const NO_STORIES: ReadonlySet<string> = new Set()
const EVERYTHING: LineRange = { from: 0, to: Infinity }
const FIRST_REVIEW = 0

/** Pages are in the order of the results' keys, which isn't always that of the story IDs. */
const nameOf = ({ storyId }: Pick<StoryResult, "storyId">) => `${storyId}/`

/** A story in which something changed, with what its line says and the kinds of its results. */
interface FoundStory {
  results: readonly StoryResult[]
  line: StoryLine | null
  kinds: readonly ResultKind[]
}

/** Saves the pages of a run. Its results have to come in the order of their keys. Whoever calls this saves the run itself. */
export async function saveRunPages(
  objects: ObjectStore,
  head: RunRecord,
  slices: AsyncIterable<RunRecord> | Iterable<RunRecord>,
  sizes = PAGE_SIZES
): Promise<SavedRun> {
  const owner = { head, review: FIRST_REVIEW }
  const pages = pagesIn(objects)
  const lists = { changes: pages.startList(), settled: pages.startList() }
  const lines = startLines(pages, sizes)
  const summary = gatherSettled()
  const facts = gatherRunFacts(head)
  /** What the run says about each of the settled results that the summary keeps. */
  const slicesOf = new WeakMap<StoryResult, RunRecord>()

  const written = mapAhead(cutPages(head, slices, sizes), async ({ list, slice }) => {
    const { page, ref } = await writePage(pages, slice, { list, review: owner.review })

    return { list, slice, ref, stories: await describeStories(slice, page, list) }
  })

  for await (const { list, ref, slice, stories } of written) {
    await lists[list].add(ref)

    for (const { kinds, line, results } of stories) {
      facts.add(results, line)

      if (line) {
        await lines.add(line, results, kinds)
      } else {
        results.forEach((result) => slicesOf.set(result, slice))
        summary.add(results)
      }
    }
  }

  const { examples, issueCount } = summary.finish()
  const { environmentChange, firstComponents, notCaptured } = facts.finish()

  const [changes, settled, changedLines, exampleHash, firstPages, notCapturedPages] = await Promise.all([
    lists.changes.finish(),
    lists.settled.finish(),
    lines.finish(),
    examples.length === 0
      ? null
      : pages.write(
          toPage(
            joinSlices(
              head,
              examples.map((result) => takeSlice(slicesOf.get(result)!, [result]))
            ),
            owner.review
          )
        ),
    firstComponents && writeComponents(pages, firstComponents),
    notCaptured && writeComponents(pages, notCaptured.components)
  ])

  return {
    ...owner,
    changes,
    settled,
    lines: changedLines,
    examples: exampleHash,
    settledIssueCount: issueCount,
    firstComponents: firstPages,
    notCaptured: notCaptured && notCapturedPages && { ...notCapturedPages, since: notCaptured.since },
    environmentChange
  }
}

/** Only a story in which something changed has a line. */
const describeStories = (slice: RunRecord, page: RunPage, list: ListName): Promise<readonly FoundStory[]> =>
  Promise.all(
    groupStories(slice).map(async (results) => ({
      results,
      kinds: findKinds(page).get(results[0]!.storyId) ?? [],
      line: list === "changes" ? await describeLine(slice, results) : null
    }))
  )

/** Saves a sorted list whose items know their names. */
async function writeComponents<Line extends { name: string }>(
  pages: Pages,
  components: readonly Line[]
): Promise<CountedList | null> {
  const list = pages.startList()

  for (const page of chunk([...components], MOST_COMPONENTS)) {
    await list.add({ hash: await pages.write(page), first: page[0]!.name.toLowerCase() })
  }

  const root = await list.finish()

  return root && { pages: root, count: components.length }
}

/** Collects lines until they fill a page. */
function startLines(pages: Pages, { mostLines }: PageSizes) {
  const list = pages.startList()
  let open = startLinePage()

  async function save(): Promise<void> {
    if (open.count > 0) {
      const page = open.finish()
      open = startLinePage()
      await list.add(await writeLines(pages, page))
    }
  }

  return {
    async add(line: StoryLine, results: readonly StoryResult[], kinds: readonly ResultKind[]) {
      open.add(
        line,
        results.map(({ mode }, index) => [mode, kinds[index]!])
      )

      if (open.count === mostLines) {
        await save()
      }
    },
    async finish() {
      await save()

      return list.finish()
    }
  }
}

const writeLines = async (pages: Pages, page: LinePage): Promise<PageRef> => ({
  hash: await pages.write(page),
  first: nameOf({ storyId: page.lines[0]!.id }),
  tally: tallyLines(page)
})

interface CutPage {
  list: ListName
  slice: RunRecord
}

/** Divides a run into pages. All results of a story are on the same one. */
async function* cutPages(
  head: RunRecord,
  slices: AsyncIterable<RunRecord> | Iterable<RunRecord>,
  sizes: PageSizes
): AsyncGenerator<CutPage, void> {
  const open = { changes: startPage(), settled: startPage() }

  for await (const slice of slices) {
    for (const story of groupStories(slice)) {
      const list = isSettled(story) ? "settled" : "changes"
      const component = findComponentId(story[0]!.storyId)

      if (isPageOver(open[list], component, sizes)) {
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
function isPageOver(
  { characters, component, count }: OpenPage,
  next: string,
  { fewResults, mostResults }: PageSizes
): boolean {
  return (
    count >= mostResults ||
    characters >= MOST_CHARACTERS ||
    (count >= fewResults && next !== component && startsPage(next))
  )
}

const startsPage = (component: string) =>
  Number.parseInt(hashBytes(component).slice(0, 8), 16) % COMPONENTS_FOR_ONE_START === 0

/** Says what the page is called, and has it as it was written. */
async function writePage(
  pages: Pages,
  slice: RunRecord,
  { list, review }: { list: ListName; review: number }
): Promise<{ page: RunPage; ref: PageRef }> {
  const page = toPage(slice, review)
  const isShared = list === "settled"

  const content = isShared ? { ...page, results: page.results.map((result) => omit(result, ["durationMs"])) } : page

  return {
    page,
    ref: {
      hash: await pages.write(content),
      first: nameOf(slice.results[0]!),
      ...(isShared && { times: slice.results.map(({ durationMs }) => durationMs) }),
      tally: tallyPage(page)
    }
  }
}

/** Each story on a page asks for them. */
const findKinds = perSlice(groupKinds)

function tallyPage(page: RunPage): Tally {
  const { addStory, finish } = gatherTally()
  findKinds(page).forEach((kinds) => addStory(kinds))

  return finish()
}

export interface OpenedRun {
  slices: SavedSlices
  /** Saves the pages that a change to this run makes different. Whoever calls this saves the run itself. */
  saveChange(this: void, changed: SlicedRun): Promise<SavedRun>
}

interface ReadPage {
  page: RunPage
  slice: RunRecord
}

/** Opens a saved run. A list of runs doesn't keep the pages of each one. */
export function openSavedRun(objects: ObjectStore, saved: SavedRun, { mostKept = MOST_KEPT } = {}): OpenedRun {
  const { changes, examples, head, lines, settled, settledIssueCount } = saved
  const pages = pagesIn(objects)
  const kept = new Map<string, ReadPage>()

  async function readPage({ hash, times }: Pick<PageRef, "hash" | "times">): Promise<ReadPage> {
    const known = kept.get(hash)

    if (known) {
      return known
    }

    const page = await pages.read<RunPage>(hash)
    const found = { page, slice: toSlice(saved, page, times) }

    if (kept.size < mostKept) {
      kept.set(hash, found)
    }

    return found
  }

  const readSlice = async (page: Pick<PageRef, "hash" | "times">) => (await readPage(page)).slice

  const readBoth = (isWanted: Readonly<Record<ListName, IsWanted>>) =>
    mergeSlices(
      head,
      mapAhead(pages.list(changes, isWanted.changes), readSlice),
      mapAhead(pages.list(settled, isWanted.settled), readSlice)
    )

  /** Finds the named stories. Most of them have changed, so this only looks for the others among the settled ones. */
  const findNamed = perSet(async (storyIds): Promise<NamedStories> => {
    const missing = new Set(storyIds)
    const tally = gatherTally()

    async function look(root: PageRef | null): Promise<void> {
      for await (const { page } of mapAhead(pages.list(root, covers(missing)), readPage)) {
        for (const [storyId, kinds] of findKinds(page)) {
          if (missing.delete(storyId)) {
            tally.addStory(kinds)
          }
        }
      }
    }

    await look(changes)
    const settledIds = new Set(missing)
    await look(settled)

    return { settledIds, tally: tidy(tally.finish(), saved.review) }
  })

  /** One result for each kind of the stories that nobody named. */
  const findStandIns = perSet(async (storyIds) => {
    const everything = tidy(joinTallies([changes, settled].map(tallyOf)), saved.review)
    const others = storyIds.size > 0 ? takeOut(everything, (await findNamed(storyIds)).tally) : everything

    return toStandIns(saved, others.kinds)
  })

  const slices: SavedSlices = {
    head,
    read(start = "") {
      const isWanted: IsWanted = ({ first }, end) =>
        (end === null || end > start) && (first <= start || first.startsWith(start))

      return readBoth({ changes: isWanted, settled: isWanted })
    },
    async *readChanges() {
      yield* mapAhead(pages.list(changes), readSlice)
      yield* slices.readExamples()
    },
    async *readStories(storyIds) {
      if (storyIds.size > 0) {
        const { settledIds } = await findNamed(storyIds)
        yield* readBoth({ changes: covers(storyIds), settled: covers(settledIds) })
      }
    },
    readKinds: findStandIns,
    async *readAlike(standIns, storyIds) {
      const { settledIds } = storyIds.size > 0 ? await findNamed(storyIds) : { settledIds: NO_STORIES }
      const isAlike = hasKind(standIns, saved.review)

      yield* readBoth({ changes: either(isAlike, covers(storyIds)), settled: either(isAlike, covers(settledIds)) })
    },
    async *readExamples() {
      if (examples !== null) {
        yield readSlice({ hash: examples })
      }
    },
    countSettledIssues: () => settledIssueCount,
    lines: openLines(pages, saved)
  }

  return {
    slices,
    async saveChange(changed) {
      const { storyIds = NO_STORIES } = changed
      const nextHead = headOf(changed)

      const owner: PageOwner = {
        head: nextHead,
        // Pages that say how they were before another review then no longer count.
        review: saved.review + (isEqual(nextHead.beforeReview, head.beforeReview) ? 0 : 1)
      }

      const { settledIds } = storyIds.size > 0 ? await findNamed(storyIds) : { settledIds: NO_STORIES }
      const moved = moveKinds(changed, saved, owner)
      const isMoved = hasKind(moved, saved.review)
      const changing = pagesIn(objects, (tallies) => tidy(joinTallies(tallies), owner.review))

      const moveKind = (kind: ResultKind) => {
        const known = forgetEarlier(kind, saved.review)

        return moved.get(nameKind(known)) ?? forgetEarlier(known, owner.review)
      }

      /** What to save about the named stories in their lines. */
      const named = new Map<string, NamedLine>()

      const changePage = (list: ListName) => async (ref: PageRef) => {
        const { page, slice } = await readPage(ref)
        const after = changed.change(slice)
        const next = toPage(after, owner.review)

        if (list === "changes" && storyIds.size > 0) {
          await rememberLines(named, { storyIds, before: slice, after, page: next })
        }

        // Reading the page as it is can already give the same, because most of a change is in the run's own file.
        return isEqual(next, toPage(toSlice(owner, page, ref.times), owner.review))
          ? ref
          : (await writePage(pages, after, { list, review: owner.review })).ref
      }

      const nextChanges = await changing.change(changes, either(isMoved, covers(storyIds)), changePage("changes"))
      const nextSettled = await changing.change(settled, either(isMoved, covers(settledIds)), changePage("settled"))

      const nextLines = await changing.change(lines, either(isMoved, covers(new Set(named.keys()))), async (ref) => {
        const page = await pages.read<LinePage>(ref.hash)

        return writeLines(pages, changeLines(page, named, moveKind))
      })

      return {
        ...saved,
        ...owner,
        changes: nextChanges,
        settled: nextSettled,
        lines: nextLines,
        examples:
          nextSettled !== settled && examples !== null
            ? await pages.write(toPage(changed.change(await readSlice({ hash: examples })), owner.review))
            : examples
      }
    }
  }
}

/** Reads the lines of a saved run. None of this opens a page with results. */
function openLines(pages: Pages, saved: SavedRun): RunLines {
  const { environmentChange, firstComponents, lines, notCaptured, review } = saved

  return {
    readSums: async () => ({
      version: pages.nameList(lines),
      stories: tidy(tallyOf(lines), review),
      environmentChange,
      firstComponentCount: firstComponents?.count ?? null,
      notCaptured: notCaptured && { since: notCaptured.since, count: notCaptured.count }
    }),
    async *readPages(count, { from, to } = EVERYTHING) {
      const starts = new Map<PageRef, number>()
      let place = 0

      // Every page and index comes by once, in the order of the list. One that is left out counts as a whole.
      const isWanted: IsWanted = (ref) => {
        const found = count(ref.tally ?? NO_TALLY)
        const isInside = found > 0 && place < to && place + found > from

        if (isInside && ref.isIndex) {
          return true
        }

        starts.set(ref, place)
        place += found

        return isInside
      }

      yield* mapAhead(pages.list(lines, isWanted), async (ref) => ({
        start: starts.get(ref)!,
        page: await pages.read<LinePage>(ref.hash)
      }))
    },
    async readChangesSince(version) {
      const earlier = await pages.findList(version)

      return earlier === undefined
        ? null
        : mapAhead(pages.compare(earlier, lines), async ([before, after]) => ({
            before: await pages.read<LinePage>(before.hash),
            after: await pages.read<LinePage>(after.hash)
          }))
    },
    readFirstComponents: (range) => readComponents(pages, firstComponents, range),
    readNotCaptured: (range) => readComponents(pages, notCaptured, range),
    toStandIns: (kinds) => toStandIns(saved, kinds)
  }
}

/** Reads a part of a list whose pages are all full, except for the last one. */
async function readComponents<Line>(
  pages: Pages,
  list: CountedList | null,
  range: LineRange
): Promise<readonly Line[]> {
  const found: Line[] = []
  let place = 0

  for await (const { hash } of pages.list(list?.pages ?? null)) {
    const start = place
    place += MOST_COMPONENTS

    if (start < range.to && place > range.from) {
      const page = await pages.read<readonly Line[]>(hash)
      found.push(...page.slice(Math.max(0, range.from - start), range.to - start))
    }
  }

  return found
}

interface NamedStories {
  /** Those in which nothing had changed. */
  settledIds: ReadonlySet<string>
  tally: Tally
}

/** Whatever asks about the same stories again gets the same answer, without reading them once more. */
function perSet<Found>(
  find: (storyIds: ReadonlySet<string>) => Promise<Found>
): (storyIds: ReadonlySet<string>) => Promise<Found> {
  const known = new WeakMap<ReadonlySet<string>, () => Promise<Found>>()

  return (storyIds) => {
    const found = known.get(storyIds) ?? once(() => find(storyIds))
    known.set(storyIds, found)

    return found()
  }
}

/** Finds the pages that have these stories, and the ones that would have them. */
function covers(storyIds: ReadonlySet<string>): IsWanted {
  const names = [...storyIds].map((storyId) => nameOf({ storyId })).toSorted(compareNames)

  return ({ first }, end) => {
    const name = names[findPlace(names, first)]

    return name !== undefined && (end === null || name < end)
  }
}

/** Finds the first name that isn't before this one. */
function findPlace(names: readonly string[], name: string): number {
  let start = 0
  let end = names.length

  while (start < end) {
    const middle = Math.floor((start + end) / 2)

    if (names[middle]! < name) {
      start = middle + 1
    } else {
      end = middle
    }
  }

  return start
}

/** Finds the pages with a result of one of these kinds. */
const hasKind =
  (names: Pick<ReadonlySet<string>, "has" | "size">, review: number): IsWanted =>
  ({ tally = NO_TALLY }) =>
    names.size > 0 && tally.kinds.some((kind) => names.has(nameKind(forgetEarlier(kind, review))))

const tallyOf = (root: PageRef | null): Tally => root?.tally ?? NO_TALLY

/** A page keeps what it remembers from an earlier review. Without this, a run would have more kinds after each review. */
const tidy = (tally: Tally, review: number): Tally => changeKinds(tally, (kind) => forgetEarlier(kind, review))

const either =
  (one: IsWanted, other: IsWanted): IsWanted =>
  (page, end) =>
    one(page, end) || other(page, end)

/**
 * Finds the kinds that a page can't keep as it is, and what becomes of them. A page can stay when reading it later gives the
 * same as changing it now. That has to be asked for every kind, because each part of a run can change with its own file.
 */
function moveKinds(changed: SlicedRun, saved: SavedRun, owner: PageOwner): ReadonlyMap<string, ResultKind> {
  const { kinds } = tidy(joinTallies([saved.changes, saved.settled, saved.lines].map(tallyOf)), saved.review)
  const after = changed.change(toStandIns(saved, kinds))
  const later = toStandIns(owner, kinds)
  const describe = (slice: RunRecord, index: number) => toPage(takeSlice(slice, [slice.results[index]!]), owner.review)

  const next = listKinds(toPage(after, owner.review))

  return new Map(
    kinds.flatMap((kind, index) =>
      isEqual(describe(after, index), describe(later, index)) ? [] : [[nameKind(kind), next[index]!] as const]
    )
  )
}

interface NamedLine {
  kinds: readonly ResultKind[]
  /** Only when the story has another one now. */
  line?: StoryLine
}

/** Keeps what a change to a page means for the lines of the stories that the change is about. */
async function rememberLines(
  named: Map<string, NamedLine>,
  {
    after,
    before,
    page,
    storyIds
  }: { storyIds: ReadonlySet<string>; before: RunRecord; after: RunRecord; page: RunPage }
): Promise<void> {
  const kinds = findKinds(page)
  const earlier = new Map(groupStories(before).map((story) => [story[0]!.storyId, story]))

  for (const story of groupStories(after)) {
    const { storyId } = story[0]!

    if (storyIds.has(storyId)) {
      const isMarked = story.some(
        ({ isFlaky = false }, index) => isFlaky !== (earlier.get(storyId)?.[index]?.isFlaky ?? false)
      )

      named.set(storyId, {
        kinds: kinds.get(storyId) ?? [],
        // Another mode can stand for a flaky story.
        ...(isMarked && { line: await describeLine(after, story) })
      })
    }
  }
}

/** Gives the stories on a page of lines their new kinds. */
function changeLines(
  { kinds, lines }: LinePage,
  named: ReadonlyMap<string, NamedLine>,
  moveKind: (kind: ResultKind) => ResultKind
): LinePage {
  const next = kinds.map(moveKind)
  const page = startLinePage()

  for (const { shots, ...line } of lines) {
    const own = named.get(line.id)

    page.add(
      own?.line ?? line,
      shots.map(([mode, kind], index) => [mode, own?.kinds[index] ?? next[kind]!])
    )
  }

  return page.finish()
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
