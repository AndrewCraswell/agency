import { takeInTurn } from "../engine/queue.ts"
import { GROWTH, isWorthGrowing, measureLoad, type Room } from "./room.ts"

/** How many stories each page captures to warm up. Later ones get faster still, but cost more than they save. */
const STORIES = 1

/**
 * Hands out stories to warm up with. The first `sure` pages start. Once they are warm, one more story each shows how much
 * they keep the processors busy, and that decides about the other pages. Stories differ so much between projects that no
 * number of pages is right for all.
 */
export function createWarmUp<Story>(options: {
  stories: readonly Story[]
  /** How many pages run in any case. */
  sure: number
  /** What the machine had before it did anything. */
  idle: Room
  /** How long the run will take. */
  runMs: number
  /** Settles when the real work is there, or can't come any more. Then nobody gets another story. */
  isOver: Promise<unknown>
  measure(this: void): Room
  now?(this: void): number
}) {
  const { idle, isOver, measure, now: readTime = Date.now, runMs, stories, sure } = options
  const take = takeInTurn(stories)
  const taken = new Map<number, number>()
  const isWarm = createMeeting(sure)
  const hasRoom = Promise.withResolvers<boolean>()
  let before: Room | null = null
  let isStopped = false
  let load: number | null = null
  /** When each page got its first story. */
  const began = new Map<number, number>()
  let startMs: number | null = null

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
      load = measureLoad(before, now)
      hasRoom.resolve(isWorthGrowing({ idle, before, now }, { startMs: startMs ?? 0, leftMs: runMs }))
    }

    return null
  }

  return {
    /** Whether the other pages can take part in the real work too. */
    hasRoom: (): Promise<boolean> => hasRoom.promise,
    load: () => load,
    /** How long the first story of a page took. Null when no page has finished one. */
    startMs: (): number | null => startMs,
    /** How long it has been going on. */
    ageMs: (): number => readTime() - Math.min(readTime(), ...began.values()),
    /** Returns the next story for a page, or null when it is warm. */
    async next(this: void, page: number): Promise<Story | null> {
      const count = taken.get(page) ?? 0
      taken.set(page, count + 1)

      if (count === 0) {
        began.set(page, readTime())
      } else {
        startMs ??= readTime() - began.get(page)!
      }

      if (isStopped) {
        return null
      }

      if (page < sure) {
        return nextForSure(count)
      }

      return page < sure * GROWTH && (await hasRoom.promise) && count < STORIES ? take() : null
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
