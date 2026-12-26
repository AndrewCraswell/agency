import { GROWTH, isWorthGrowing, type Room } from "./room.ts"

/** How long to measure before deciding. A shorter time says more about single stories than about all of them. */
const WATCH_MS = 3000

/**
 * Decides when the pages beyond the usual ones take part. How much a page keeps the processors busy differs between
 * projects, and also between runs. A story with a new look is captured twice, for example, and mostly waits the second time.
 * So this measures while the usual pages work, and adds others as soon as there is room for them.
 */
export function createExtraPages(options: {
  usual: number
  most: number
  measure(this: void): Room
  now?(this: void): number
}) {
  const { measure, most, now = Date.now, usual } = options
  const idle = measure()
  let changed = Promise.withResolvers<void>()
  let count = Math.min(usual, most)
  let isOver = false
  let since = now()
  let before = idle
  let startMs: number | null = null

  function measureAgain() {
    since = now()
    before = measure()
  }

  function change(next: number) {
    count = Math.min(most, Math.max(1, next))
    changed.resolve()
    changed = Promise.withResolvers()
    measureAgain()
  }

  const add = () => change(count * GROWTH)

  return {
    /** What the machine had before it did anything. */
    idle,
    /** How many pages take part now. */
    count: (): number => count,
    /** Starts to measure. Call this when the real work starts, with how long a page's first story took in the warm-up. */
    start(this: void, warmUpMs: number | null = null): void {
      startMs = warmUpMs
      measureAgain()
    },
    add,
    /** Goes on with this many pages at most, because more are too much for the machine. Those that have a story finish it. */
    limitTo: (limit: number) => change(Math.min(count, limit)),
    /** Adds pages if there is room. Call this after each story, with how long it took and how long the run still takes. */
    review(this: void, storyMs: number, leftMs: number): void {
      startMs ??= storyMs

      if (count === most || now() - since < WATCH_MS) {
        return
      }

      if (isWorthGrowing({ idle, before, now: measure() }, { startMs, leftMs })) {
        add()
      } else {
        measureAgain()
      }
    },
    /** Nothing is left to do, so no page has to wait for its turn any more. */
    end(this: void): void {
      isOver = true
      changed.resolve()
    },
    /** Waits until a page can take part. Returns false when the work is done before that. The first page is 0. */
    async isWanted(this: void, page: number): Promise<boolean> {
      while (page >= count && !isOver) {
        await changed.promise
      }

      return page < count
    }
  }
}
