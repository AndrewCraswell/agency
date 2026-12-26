/** What a farm needs to know to choose how many machines a run gets. */
export interface Workload {
  /** How long one page would need for everything that is left, in milliseconds. */
  workMs: number
  /** How many pages each machine captures with. */
  pages: number
  /** How much time is left for it. */
  withinMs: number
}

/**
 * Pages are never busy all the time. Near the end some have nothing left, and no two machines are equally fast. A run that
 * takes longer than it should is worse than one more machine.
 */
const BUSY_SHARE = 0.85

/** How long a new machine takes until it does as much as the others, when it had no time to warm up. */
export const LATE_START_MS = 10_000

/** Returns how many machines finish the work in time. Fewer cost less, because each one first has to get ready. */
export function countMachines({ workMs, pages, withinMs }: Workload): number {
  return Math.max(1, Math.ceil(workMs / (pages * Math.max(1, withinMs) * BUSY_SHARE)))
}

/** Returns how many machines to add to the ones that are there. None if it's too late for them to help. */
export function countMissing({ workMs, pages, withinMs }: Workload, present: number): number {
  const missingMs = workMs - present * pages * Math.max(0, withinMs) * BUSY_SHARE
  const helpfulMs = withinMs - LATE_START_MS

  return missingMs <= 0 || helpfulMs <= 0 ? 0 : Math.ceil(missingMs / (pages * helpfulMs * BUSY_SHARE))
}
