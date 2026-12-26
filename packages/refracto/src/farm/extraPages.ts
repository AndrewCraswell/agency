import { hasRoom, LONGEST_START_MS, type Room } from "./room.ts"

/** How long to measure before deciding. A shorter time says more about single stories than about all of them. */
const WATCH_MS = 3000

/**
 * Decides when the pages beyond the usual ones take part. How much a page keeps the processors busy differs between
 * projects, and also between runs. A story with a new look is captured twice, for example, and mostly waits the second time.
 * So this measures while the usual pages work, and adds the others as soon as there is room for them.
 */
export function createExtraPages(options: {
  usual: number
  most: number
  measure(this: void): Room
  now?(this: void): number
}) {
  const { measure, most, now = Date.now, usual } = options
  const added = Promise.withResolvers<void>()
  let count = usual
  let isOver = false
  let since = now()
  let before = measure()
  let startMs: number | null = null

  function measureAgain() {
    since = now()
    before = measure()
  }

  function add() {
    count = most
    added.resolve()
  }

  return {
    /** How many pages take part now. */
    count: (): number => count,
    /** Starts to measure. Call this when the real work starts, with how long a page's first story took in the warm-up. */
    start(this: void, warmUpMs: number | null = null): void {
      startMs = warmUpMs
      measureAgain()
    },
    add,
    /** Adds the other pages if there is room. Call this after each story, with how long it took. */
    review(this: void, storyMs: number): void {
      startMs ??= storyMs

      if (count === most || startMs > LONGEST_START_MS || now() - since < WATCH_MS) {
        return
      }

      if (hasRoom(before, measure())) {
        add()
      } else {
        measureAgain()
      }
    },
    /** Nothing is left to do, so no page has to wait for its turn any more. */
    end(this: void): void {
      isOver = true
      added.resolve()
    },
    /** Waits until a page can take part. Returns false when the work is done before that. The first page is 0. */
    async isWanted(this: void, page: number): Promise<boolean> {
      if (page >= count && !isOver) {
        await added.promise
      }

      return page < count
    }
  }
}
