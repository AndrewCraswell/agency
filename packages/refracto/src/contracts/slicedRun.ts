import type { RunRecord } from "./runRecord.ts"

/**
 * A run in slices, because a large one has more results than fit into memory. A slice is the run with only some of its
 * results, and with only what people decided about those. Everything else in it is the same as in the whole run.
 */
export interface SavedSlices {
  /** The run without any results. */
  readonly head: RunRecord
  /**
   * Reads every slice, one after the other, in the order of the keys. All results of a story are in the same one. This can
   * happen more than once. With `start`, only the stories whose ID starts with it have to be there.
   */
  read(this: void, start?: string): AsyncIterable<RunRecord>
}

/** A saved run with changes that nobody has saved yet. They only happen while someone reads the slices. */
export interface SlicedRun {
  readonly saved: SavedSlices
  /** Makes the changed slice from the saved one. For the same object, it returns the same object. */
  change(this: void, saved: RunRecord): RunRecord
}
