import type { RunLines } from "./runLines.ts"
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
  /**
   * Reads only what someone can decide about, in the same way. Most stories of most runs are settled: nothing has changed
   * in them. Of those, it only has to return single results that show what the others are like. These examples come last,
   * and everything else in the order of the keys.
   */
  readChanges(this: void): AsyncIterable<RunRecord>
  /** Reads only those examples. */
  readExamples(this: void): AsyncIterable<RunRecord>
  /** Reads the slices with these stories, in the order of the keys. Other stories can be in them, too. */
  readStories(this: void, storyIds: ReadonlySet<string>): AsyncIterable<RunRecord>
  /**
   * Makes a slice with stand-ins for all other stories: one result for each `ResultKind` among them. Whatever happens to it
   * also happens to every result of that kind. Its key only means something to `readAlike`.
   */
  readKinds(this: void, storyIds: ReadonlySet<string>): Promise<RunRecord>
  /** Reads the slices with results that these stand-ins stand for, together with those that have the named stories. */
  readAlike(this: void, standIns: ReadonlySet<string>, storyIds: ReadonlySet<string>): AsyncIterable<RunRecord>
  /** How many accessibility issues all settled stories have. */
  countSettledIssues(this: void): number
  /** One line for each story that someone can decide about. */
  readonly lines: RunLines
}

/** A saved run with changes that nobody has saved yet. They only happen while someone reads the slices. */
export interface SlicedRun {
  readonly saved: SavedSlices
  /** Makes the changed slice from the saved one. For the same object, it returns the same object. */
  change(this: void, saved: RunRecord): RunRecord
  /**
   * The stories that the change is about. All others only change together with every result of the same kind, so that saving
   * a decision about one story doesn't read a large run.
   */
  readonly storyIds?: ReadonlySet<string>
}
