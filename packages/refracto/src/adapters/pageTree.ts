import { collect } from "../collect.ts"
import { compressText, decompressText } from "../compressedText.ts"
import type { ObjectStore } from "../contracts/objectStore.ts"
import type { Tally } from "../contracts/runLines.ts"
import { hashBytes } from "../hash.ts"
import { joinTallies, NO_TALLY } from "../storyTally.ts"

const PAGES = "run-slices/"

/** How many pages one index names. Two levels are then enough for millions of results. */
const MOST_ENTRIES = 100

/** A Worker has six connections, and more pages on their way would only take up memory. */
const PAGES_AT_ONCE = 6

/** Names a page of a sorted list. */
export interface PageRef {
  hash: string
  /** The name of the first item on it. */
  first: string
  /** Whether it is an index, which names other pages. */
  isIndex?: true
  /** How long each result on it took. Without the times, the page is the same in many runs. */
  times?: readonly number[]
  /** How many stories of each kind are on it, or on all pages that this index leads to. */
  tally?: Tally
}

/** `page` has the part of a list from its first item to the one at `end`. A null `end` is the end of the list. */
export type IsWanted = (page: PageRef, end: string | null) => boolean

/**
 * Keeps small pages in an object store. A page's name comes from its content, so runs share those that are the same, and a
 * page never changes. `join` makes the tally of an index from those of its pages.
 */
export function pagesIn(objects: ObjectStore, join: (tallies: readonly Tally[]) => Tally = joinTallies) {
  async function read<Content>(hash: string): Promise<Content> {
    const stored = await objects.read(PAGES + hash)

    if (!stored) {
      throw new Error("A part of this run is missing.")
    }

    return JSON.parse(await decompressText(new Blob([new Uint8Array(stored.bytes)])))
  }

  async function write<Content>(content: Content): Promise<string> {
    const text = JSON.stringify(content)
    const hash = hashBytes(text)

    // Asking costs far less than writing, and most pages of most runs are already there.
    if (!(await objects.has(PAGES + hash))) {
      await objects.write(PAGES + hash, await compressText(text), {
        contentType: "application/gzip",
        isImmutable: true
      })
    }

    return hash
  }

  /** Lists the pages of a list in their order, without opening them. */
  async function* list(
    root: PageRef | null,
    isWanted: IsWanted = () => true,
    last: string | null = null
  ): AsyncGenerator<PageRef, void> {
    if (!root || !isWanted(root, last)) {
      return
    }

    if (!root.isIndex) {
      yield root

      return
    }

    const entries = await read<readonly PageRef[]>(root.hash)

    for (const [index, entry] of entries.entries()) {
      yield* list(entry, isWanted, entries[index + 1]?.first ?? last)
    }
  }

  const writeIndex = async (entries: readonly PageRef[]): Promise<PageRef> => ({
    hash: await write(entries),
    first: entries[0]!.first,
    isIndex: true,
    ...(entries[0]!.tally && { tally: join(entries.map(({ tally = NO_TALLY }) => tally)) })
  })

  /** Replaces some pages of a list, and opens only the indexes that lead to them. The new pages have to start the same. */
  async function change(
    root: PageRef | null,
    isWanted: IsWanted,
    changePage: (page: PageRef) => Promise<PageRef>,
    last: string | null = null
  ): Promise<PageRef | null> {
    if (!root || !isWanted(root, last)) {
      return root
    }

    if (!root.isIndex) {
      return changePage(root)
    }

    const entries = await read<readonly PageRef[]>(root.hash)

    async function* changeEntries() {
      for (const [index, entry] of entries.entries()) {
        yield { entry, end: entries[index + 1]?.first ?? last }
      }
    }

    const changed = await collect(
      mapAhead(
        changeEntries(),
        async ({ entry, end }) => (await change(entry, isWanted, changePage, end)) ?? entry,
        // Each of them already works on several pages at the same time.
        entries[0]!.isIndex ? 1 : PAGES_AT_ONCE
      )
    )

    return changed.every((entry, index) => entry === entries[index]) ? root : writeIndex(changed)
  }

  /** Gives a list a name that says exactly what is in it. */
  const nameList = (root: PageRef | null): string => (root ? `${root.isIndex ? "index" : "page"}-${root.hash}` : "none")

  /** Finds a list by its name, which can come from a web address. Undefined when it isn't there. */
  async function findList(name: string): Promise<PageRef | null | undefined> {
    if (name === "none") {
      return null
    }

    const { hash, kind } = /^(?<kind>index|page)-(?<hash>[\da-f]{64})$/.exec(name)?.groups ?? {}

    if (hash === undefined || !(await objects.has(PAGES + hash))) {
      return undefined
    }

    return { hash, first: "", ...(kind === "index" && { isIndex: true }) }
  }

  /** Finds the pages that are different in two states of one list. A decision never adds a page, or takes one away. */
  async function* compare(
    before: PageRef | null,
    after: PageRef | null
  ): AsyncGenerator<readonly [before: PageRef, after: PageRef], void> {
    if (before?.hash === after?.hash) {
      return
    }

    if (!before || !after || before.isIndex !== after.isIndex) {
      throw new Error("These are two different lists.")
    }

    if (!before.isIndex) {
      yield [before, after]

      return
    }

    const [earlier, later] = await Promise.all([before, after].map(({ hash }) => read<readonly PageRef[]>(hash)))

    for (const [index, entry] of later!.entries()) {
      yield* compare(earlier![index] ?? null, entry)
    }
  }

  /** Starts a list, whose pages have to come in their order. It only keeps one page of each level of the index. */
  function startList() {
    const levels: PageRef[][] = []

    async function addTo(level: number, page: PageRef): Promise<void> {
      const entries = (levels[level] ??= [])
      entries.push(page)

      if (entries.length > MOST_ENTRIES) {
        levels[level] = [page]
        await addTo(level + 1, await writeIndex(entries.slice(0, -1)))
      }
    }

    return {
      add: (page: PageRef) => addTo(0, page),
      /** Saves what is left of the index. Returns null for an empty list. */
      async finish(): Promise<PageRef | null> {
        for (let level = 0; level < levels.length; level += 1) {
          const entries = levels[level]!

          if (level === levels.length - 1 && entries.length === 1) {
            return entries[0]!
          }

          await addTo(level + 1, await writeIndex(entries))
        }

        return null
      }
    }
  }

  return { read, write, list, change, nameList, findList, compare, startList }
}

/** Works on a few items at the same time, and returns the results in the order of the items. */
export async function* mapAhead<Item, Result>(
  items: AsyncIterable<Item>,
  map: (item: Item) => Promise<Result>,
  mostAtOnce = PAGES_AT_ONCE
): AsyncGenerator<Result, void> {
  const started: Promise<Result>[] = []

  for await (const item of items) {
    const result = map(item)
    // Whoever waits for the result gets the failure. Nobody does when an earlier one fails.
    result.catch(() => undefined)
    started.push(result)

    if (started.length === mostAtOnce) {
      yield await started.shift()!
    }
  }

  while (started.length > 0) {
    yield await started.shift()!
  }
}
