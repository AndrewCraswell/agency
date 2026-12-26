/**
 * More pages only help while the processors have time for them. A cloud's processors work in pairs that share most of
 * their parts, so from about here on every page makes the others slower.
 */
const MOST_LOAD = 0.62

/** How many times as many pages a machine gets when it has room for more. */
export const GROWTH = 2

/** What a machine did and has at one moment. */
export interface Room {
  /** How long all processors have worked so far, and how long they have been there, in milliseconds. */
  worked: number
  all: number
  /** Memory in bytes. */
  freeMemory: number
}

/** Returns which share of the time between two moments the processors have worked. */
export function measureLoad(before: Room, now: Room): number {
  return (now.worked - before.worked) / Math.max(1, now.all - before.all)
}

/**
 * Whether `GROWTH` times as many pages are worth starting, going by what the machine did between two moments. That needs
 * enough memory and processor time for them. The new ones slow the others down until they have started, so the run also has to
 * last long enough after that.
 */
export function isWorthGrowing(
  { before, idle, now }: { /** What the machine had before it did anything. */ idle: Room; before: Room; now: Room },
  {
    leftMs,
    startMs
  }: { /** How long a page takes to start. */ startMs: number; /** How long the run still takes. */ leftMs: number }
): boolean {
  const usedMemory = idle.freeMemory - now.freeMemory
  // How many times as much all pages together get done after that.
  const gain = Math.min(GROWTH, MOST_LOAD / measureLoad(before, now))
  const slowStartMs = (startMs * GROWTH) / gain
  const won = (gain - 1) * (leftMs - slowStartMs)
  const lost = (1 - gain / GROWTH) * slowStartMs

  return now.freeMemory > usedMemory * (GROWTH - 1) && leftMs >= slowStartMs * 2 && won > lost
}
