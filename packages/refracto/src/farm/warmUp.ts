import { takeInTurn } from "../engine/queue.ts"

/** How many stories each page captures to warm up. Later ones get faster still, but cost more than they save. */
const STORIES = 1

/**
 * More pages only help while the processors have time for them. A cloud's processors work in pairs that share most of
 * their parts, so from about here on every page makes the others slower.
 */
const MOST_LOAD = 0.62

/** How long all processors have worked so far, and how long they have been there, in milliseconds. */
export interface ProcessorTimes {
  worked: number
  all: number
}

/**
 * Hands out stories to warm up with. The first `sure` pages start. Once they are warm, one more story each shows how much
 * they keep the processors busy, and that decides about the other pages. Stories differ so much between projects that no
 * number of pages is right for all.
 */
export function createWarmUp<Story>(options: {
  stories: readonly Story[]
  /** How many pages run in any case. */
  sure: number
  /** Settles when the real work is there, or can't come any more. Then nobody gets another story. */
  isOver: Promise<unknown>
  measure(this: void): ProcessorTimes
}) {
  const { isOver, measure, stories, sure } = options
  const take = takeInTurn(stories)
  const taken = new Map<number, number>()
  const isWarm = createMeeting(sure)
  const hasRoom = Promise.withResolvers<boolean>()
  let before: ProcessorTimes | null = null
  let isStopped = false
  let load: number | null = null

  function stop() {
    isStopped = true
    hasRoom.resolve(false)
    isWarm.end()
  }

  void isOver.then(stop, stop)

  async function nextForSure(count: number): Promise<Story | null> {
    if (count < STORIES) {
      return take()
    }

    if (count === STORIES) {
      await isWarm.arrive()
      before ??= measure()

      return isStopped ? null : take()
    }

    // The first page that is finished ends the measurement, because from now on it does nothing.
    if (before && load === null && !isStopped) {
      const now = measure()
      load = (now.worked - before.worked) / Math.max(1, now.all - before.all)
      hasRoom.resolve(load < MOST_LOAD)
    }

    return null
  }

  return {
    /** Whether a page takes part in the real work. */
    isWanted: async (page: number): Promise<boolean> => page < sure || (await hasRoom.promise),
    load: () => load,
    /** Returns the next story for a page, or null when it is warm. */
    async next(this: void, page: number): Promise<Story | null> {
      const count = taken.get(page) ?? 0
      taken.set(page, count + 1)

      if (isStopped) {
        return null
      }

      if (page < sure) {
        return nextForSure(count)
      }

      return (await hasRoom.promise) && count < STORIES ? take() : null
    }
  }
}

/** Lets everyone go on once all have arrived. */
function createMeeting(size: number) {
  const { promise, resolve } = Promise.withResolvers<void>()
  let arrived = 0

  return {
    end: () => resolve(),
    arrive(): Promise<void> {
      arrived += 1

      if (arrived === size) {
        resolve()
      }

      return promise
    }
  }
}
