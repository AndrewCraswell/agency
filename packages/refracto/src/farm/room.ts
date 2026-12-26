/**
 * More pages only help while the processors have time for them. A cloud's processors work in pairs that share most of
 * their parts, so from about here on every page makes the others slower.
 */
const MOST_LOAD = 0.62

/** What a machine did and has at one moment. */
export interface Room {
  /** How long all processors have worked so far, and how long they have been there, in milliseconds. */
  worked: number
  all: number
  /** Memory in bytes. */
  freeMemory: number
  allMemory: number
}

/** Returns which share of the time between two moments the processors have worked. */
export function measureLoad(before: Room, now: Room): number {
  return (now.worked - before.worked) / Math.max(1, now.all - before.all)
}

/**
 * The longest that a page may need for its first story, which also starts the code of the whole Storybook. A page that needs
 * longer does too little in the rest of a run to make up for it, and slows the others down until then.
 */
export const LONGEST_START_MS = 8000

/** Whether a machine can take twice as many pages as it had between two moments. They need about as much memory again. */
export function hasRoom(before: Room, now: Room): boolean {
  return measureLoad(before, now) < MOST_LOAD && now.freeMemory > now.allMemory / 2
}
