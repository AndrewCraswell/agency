import type { BaselineChange, BaselineManifest, BaselineScope } from "./baselines.ts"
import type { RunRecord } from "./runRecord.ts"
import type { SlicedRun } from "./slicedRun.ts"
import type { StartedRunStore } from "./startedRun.ts"

/** Keeps run records and approved baselines. */
export interface RecordStore extends RunStore, BaselineStore {}

/** Which runs to list. A list of one branch or pull request leaves out runs of named stories. */
export interface RunFilter {
  /** Only runs that are older than the one with this ID. */
  before?: string | undefined
  /** Only runs that are newer than the one with this ID. */
  after?: string | undefined
  branch?: string | undefined
  /** The number of a pull request. */
  pullRequest?: number | undefined
}

/** Keeps the records of runs, and what people decided about them. */
export interface RunStore {
  /** A trusted publisher with direct access to the images. Return false for runs requiring local streaming. */
  publishReview?(this: void, head: RunRecord, read: () => AsyncIterable<RunRecord>): Promise<boolean>
  name: string
  /**
   * Saves a run. One that doesn't fit into memory comes without its results, together with slices that have them in the order
   * of their keys. It only exists once all of them are saved.
   */
  saveRun(this: void, run: RunRecord, slices?: AsyncIterable<RunRecord>): Promise<void>
  /**
   * Changes a saved run and returns the result. `change` gets the run as it is saved. When two changes overlap, the second
   * one starts from what the first one saved. Saves nothing if `change` rejects. Rejects if the run doesn't exist.
   */
  updateRun(id: string, change: (run: SlicedRun) => Promise<SlicedRun>): Promise<SlicedRun>
  /** Opens a run whose results are read in slices, so that it can have more of them than fit into memory. */
  openRun(this: void, id?: string): Promise<SlicedRun | null>
  /** Opens up to `limit` runs in the same way, the newest first. */
  openRuns(this: void, limit: number, filter?: RunFilter): Promise<readonly SlicedRun[]>
  /** Reads a run with all of its results. Without an ID, returns the latest run. */
  loadRun(this: void, id?: string): Promise<RunRecord | null>
  /** Only a store that several machines use has this. */
  started?: StartedRunStore
}

/** Keeps approved baselines. They often live apart from the runs, in git. */
export interface BaselineStore {
  /** With keys, it only has to find what is approved for those, so a large project's approvals aren't all read. */
  loadBaselines(scope: BaselineScope, keys?: readonly string[]): Promise<BaselineManifest | null>
  /** Finds the project's baselines from other environments with the same operating system and browser, newest first. */
  findPreviousBaselines(scope: BaselineScope, keys?: readonly string[]): Promise<readonly BaselineManifest[]>
  /**
   * Applies every change or none, and loses nothing when two updates overlap. Rejects if an entry no longer matches the
   * change's `from`, or if reading the changes does. Those of one component come one after the other, and a store can read
   * all of them again. Returns the ID of the commit, or null when nothing was committed. `takesBack` only changes what the
   * commit says.
   */
  updateBaselines(
    scope: BaselineScope,
    changes: Iterable<BaselineChange> | AsyncIterable<BaselineChange>,
    options?: { takesBack?: boolean }
  ): Promise<string | null>
  /** Finds the newest commit of the run's branch. Only a store that commits to branches itself has this. */
  findNewestCommit?(this: void, scope: BaselineScope): Promise<string | null>
}
