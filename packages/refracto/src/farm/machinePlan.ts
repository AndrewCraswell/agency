/** What a farm needs to know to choose how many machines a run gets. */
export interface Workload {
  /** How long one page would need for everything that is left, in milliseconds. */
  workMs: number
  /** How many pages each machine captures with. */
  pages: number
  /** How much time is left for it. */
  withinMs: number
  /**
   * How much longer than usual a page needs for its first story, because it starts the code of the whole Storybook. Most
   * projects need no time worth counting, but one with 60 MB of code can need 20 seconds.
   */
  startMs?: number
}

/**
 * Pages are never busy all the time. Near the end some have nothing left, and no two machines are equally fast. A run that
 * takes longer than it should is worse than one more machine.
 */
const BUSY_SHARE = 0.75

/**
 * The least time to plan with. A project that starts even slower can't keep to its target. More machines would then cost much
 * and hardly make the run shorter, because most of them would only start.
 */
const SHORTEST_MS = 10_000

/** How long a new machine takes until it does as much as the others, when it had no time to warm up. */
export const LATE_START_MS = 10_000

/**
 * A run can turn out to be much more work than anyone could know, and then be late whatever happens. New machines still make
 * it shorter, so what is left has to be done within this time.
 */
const CATCH_UP_FACTOR = 1.5

/** Returns how many machines finish the work in time. Fewer cost less, because each one first has to get ready. */
export function countMachines({ workMs, pages, withinMs, startMs = 0 }: Workload): number {
  return Math.max(1, Math.ceil(workMs / (pages * Math.max(SHORTEST_MS, withinMs - startMs) * BUSY_SHARE)))
}

/** Returns how many machines to add to the ones that are there. None if those are done before new ones could help. */
export function countMissing({ workMs, pages, withinMs, startMs = 0 }: Workload, present: number): number {
  const lateMs = LATE_START_MS + startMs
  const leftMs = Math.max(lateMs * CATCH_UP_FACTOR, withinMs)
  const missingMs = workMs - present * pages * leftMs * BUSY_SHARE

  return missingMs <= 0 ? 0 : Math.ceil(missingMs / (pages * (leftMs - lateMs) * BUSY_SHARE))
}
