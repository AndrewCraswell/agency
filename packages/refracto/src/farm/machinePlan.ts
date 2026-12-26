import { sumBy } from "es-toolkit"

/** What a farm needs to know to choose how many machines a run gets. */
export interface Workload {
  /** How long one page would need for everything that is left, in milliseconds. */
  workMs: number
  /** How many pages each machine captures with. */
  pages: number
  /** How much time is left for it. */
  withinMs: number
  /**
   * How much longer than usual pages need for their first story, because it starts the code of the whole Storybook. Each value
   * stands for the same share of all pages. One value wouldn't do, because some machines of a cloud need twice as long as
   * others. In a project that starts slowly, those don't get to capture anything in time.
   */
  starts?: readonly number[]
}

/** The pages that a run already has. */
export interface Crew {
  /** How many capture one story after another. */
  running: number
  /** The others, with for how long they have been starting. That is less than zero while their machine isn't there yet. */
  starting: readonly { pages: number; forMs: number }[]
  /** How long that takes, like for new ones. */
  starts: readonly number[]
}

/**
 * Pages are never busy all the time. Near the end some have nothing left, and no two machines are equally fast. A run that
 * takes longer than it should is worse than one more machine.
 */
export const BUSY_SHARE = 0.75

/**
 * Which share of its time a page has to capture for at least, and which share of a run is always for the machines. It limits
 * what being in time may cost: a run that can't be in time takes longer with fewer machines. More of them would also slow each
 * other down, because all pages that start at the same moment need as much of the cloud's processors as they can get.
 */
export const LEAST_SHARE = 0.4

/** How long a page captures on average in a time that begins with its start. */
function capturingMs(ms: number, starts: readonly number[]): number {
  return starts.length === 0 ? Math.max(0, ms) : sumBy([...starts], (start) => Math.max(0, ms - start)) / starts.length
}

/** Returns the time that is left, or more if new pages couldn't do enough in it. They only start after `lateMs`. */
function timeToPlan(withinMs: number, starts: readonly number[], lateMs = 0): number {
  const isEnough = (ms: number) => capturingMs(ms - lateMs, starts) >= ms * LEAST_SHARE
  let enough = Math.max(1000, withinMs)
  let tooShort = enough

  while (!isEnough(enough)) {
    tooShort = enough
    enough *= 2
  }

  while (enough - tooShort > 100) {
    const middle = (enough + tooShort) / 2

    if (isEnough(middle)) {
      enough = middle
    } else {
      tooShort = middle
    }
  }

  return enough
}

/** Returns how many machines finish the work in time. Fewer cost less, because each one first has to get ready. */
export function countMachines({ workMs, pages, withinMs, starts = [] }: Workload): number {
  const eachMs = capturingMs(timeToPlan(withinMs, starts), starts) * pages * BUSY_SHARE

  return Math.max(1, Math.ceil(workMs / eachMs))
}

/**
 * Returns how many machines to add to the ones that are there, when a new one takes `readyMs` until its browser is open. None
 * if those are done before new ones could help.
 */
export function countMissing({ workMs, pages, withinMs, starts = [] }: Workload, crew: Crew, readyMs: number): number {
  const missingMs = (ms: number) => {
    const startingMs = sumBy([...crew.starting], ({ forMs, pages: count }) => {
      const starts = crew.starts.length === 0 ? [0] : crew.starts

      return (
        count *
        capturingMs(
          ms,
          starts.map((start) => Math.max(0, start - forMs))
        )
      )
    })

    return workMs - (crew.running * Math.max(0, ms) + startingMs) * BUSY_SHARE
  }

  const planMs = timeToPlan(withinMs, starts, readyMs)

  if (missingMs(withinMs) <= 0 || missingMs(planMs) <= 0) {
    return 0
  }

  return Math.ceil(missingMs(planMs) / (capturingMs(planMs - readyMs, starts) * pages * BUSY_SHARE))
}

/** How many values describe how much something differs. */
const SPREAD = 9

/** Returns a few values that stand for all, from the smallest to the largest. */
export function takeSpread(values: readonly number[]): number[] {
  const sorted = values.toSorted((a, b) => a - b)

  return sorted.length <= SPREAD
    ? sorted
    : Array.from({ length: SPREAD }, (_value, index) => sorted[Math.floor(((index + 0.5) / SPREAD) * sorted.length)]!)
}
