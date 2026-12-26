import { sumBy } from "es-toolkit"
import { takeSpread } from "./machinePlan.ts"
import { median } from "./median.ts"
import type { TaskReport } from "./taskQueue.ts"

/** What a farm keeps about how pages start. Each value stands for the same share of all pages, in milliseconds. */
export interface StartMemory {
  /** How much longer than usual the code took to start in a page's first story, when nothing was warm. */
  cold?: readonly number[]
  /** The same for pages of machines that had warmed up, or had tried to. */
  warm?: readonly number[]
  /** How many runs to skip the warm-up for after the last useless one, and how many of those are left. */
  warmUp?: { skip: number; left: number }
}

/**
 * How many runs go without a warm-up at most. After a useless one, the next run skips it, then two, then four. So a project
 * that it never helps hardly pays for trying, and one that has changed soon has it again.
 */
const MOST_SKIPPED = 64

/**
 * Measures how long pages take to start, and whether a warm-up helps. `usualMs` is how long a story takes after that. Projects
 * differ too much for fixed numbers: most need a second, but one that has all of its code in a single file can need 20.
 */
export function createPageStarts(last: StartMemory | null, usualMs: number) {
  const canWarmUp = last !== null && (last.warmUp?.left ?? 0) === 0
  /** How long the code took to start in a page's first story, when nothing was warm and after a warm-up. */
  const cold: number[] = []
  const warm: number[] = []
  /** The same for later stories. */
  const later = { count: 0, startMs: 0 }

  function beyondUsual(starts: readonly number[]): number[] {
    const usual = later.startMs / Math.max(1, later.count)

    return starts.map((ms) => Math.max(0, ms - usual))
  }

  /**
   * How much longer pages need when nothing is warm. `starting` says for how long pages have been working that haven't finished
   * their first story. In a project's first run, as long as they are the most, they show that it takes at least that long.
   */
  function whenCold(starting: readonly number[]): readonly number[] {
    const seen = beyondUsual(cold)

    if (last?.cold) {
      return worse(seen, last.cold)
    }

    return takeSpread(starting.length > seen.length ? [...seen, ...starting] : seen)
  }

  function planWarmUps(): NonNullable<StartMemory["warmUp"]> {
    const { left, skip } = last?.warmUp ?? { skip: 0, left: 0 }

    if (warm.length === 0) {
      return { skip, left: Math.max(0, left - 1) }
    }

    const hasHelped = median(beyondUsual(warm)) < median(cold.length > 0 ? beyondUsual(cold) : (last?.cold ?? [])) / 2
    const next = hasHelped ? 0 : Math.min(MOST_SKIPPED, Math.max(1, skip * 2))

    return { skip: next, left: next }
  }

  return {
    /** Whether this run warms up. */
    canWarmUp,
    /** How long the first story of a page takes on most machines when nothing is warm. Null when nobody knows yet. */
    coldMs: last?.cold ? mostOf(last.cold) + usualMs : null,
    whenCold,
    /**
     * The same for the machines that a run starts with. Until a warm-up has shown that it helps, nobody counts on it.
     */
    atFirst: (starting: readonly number[]): readonly number[] =>
      canWarmUp && last.warm ? worse(beyondUsual(warm), last.warm) : whenCold(starting),
    /** Notes how long the code took to start for a story. */
    note(this: void, { page, startMs }: TaskReport): void {
      if (startMs === undefined) {
        return
      }

      if (!page) {
        later.count += 1
        later.startMs += startMs

        return
      }

      if (page.hadWarmUp) {
        warm.push(startMs)
      }

      if (!page.isWarm) {
        cold.push(startMs)
      } else if (page.coldMs !== undefined) {
        cold.push(Math.max(0, page.coldMs - usualMs))
      }
    },
    /** What the next run can start from. */
    remember: (): StartMemory => ({
      cold: cold.length > 0 ? takeSpread(beyondUsual(cold)) : last?.cold,
      warm: warm.length > 0 ? takeSpread(beyondUsual(warm)) : last?.warm,
      warmUp: planWarmUps()
    })
  }
}

const average = (values: readonly number[]) =>
  values.length === 0 ? 0 : sumBy([...values], (value) => value) / values.length

/** What a run has seen counts once it's worse than what the farm remembers. Until then, only the quickest may have been seen. */
const worse = (seen: readonly number[], last: readonly number[]) =>
  average(seen) > average(last) ? takeSpread(seen) : last

/** Leaves out the slowest machines, because waiting for them would keep all others waiting too. */
const mostOf = (values: readonly number[]) => values.toSorted((a, b) => a - b)[Math.floor(values.length * 0.75)] ?? 0
