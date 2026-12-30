import { compressText, decompressText } from "../compressedText.ts"
import type { ObjectStore } from "../contracts/objectStore.ts"
import { hashBytes } from "../hash.ts"

const PAGES = "run-pages/"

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
}

/** The part of a list from `start` on. A null `end` is the end of the list. */
type IsWanted = (start: string, end: string | null) => boolean

/**
 * Keeps small pages in an object store. A page's name comes from its content, so runs share those that are the same, and a
 * page never changes.
 */
export function pagesIn(objects: ObjectStore) {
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
    if (!root || !isWanted(root.first, last)) {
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

  /** Starts a list, whose pages have to come in their order. It only keeps one page of each level of the index. */
  function startList() {
    const levels: PageRef[][] = []

    const writeIndex = async (entries: readonly PageRef[]): Promise<PageRef> => ({
      hash: await write(entries),
      first: entries[0]!.first,
      isIndex: true
    })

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

  return { read, write, list, startList }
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
