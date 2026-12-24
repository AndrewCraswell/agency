import type { Box } from "./runRecord.ts"

/** The elements that a story marks because their content changes by itself. Nothing in them counts as a change. */
export interface IgnoredElements {
  /** The parts of the image that they cover. */
  areas: readonly Box[]
  /** Hash of the same image without them. This is the one that gets compared. */
  image: string
}
