import type { Box } from "./runRecord.ts"

/** The elements that a story marks because their content changes by itself. Nothing in them counts as a change. */
export interface IgnoredElements {
  /** The parts of the story's image that they cover. */
  areas: readonly Box[]
  /**
   * Hash of the same image without them. This is the one that gets compared. When they made the page larger, it only has the
   * size that the page has without them, so an area can lie outside it.
   */
  image: string
}
