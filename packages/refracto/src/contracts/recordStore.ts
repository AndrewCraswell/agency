import type { BaselineChange, BaselineManifest, BaselineScope } from "./baselines.ts"
import type { RunRecord } from "./runRecord.ts"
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
  name: string
  saveRun(this: void, run: RunRecord): Promise<void>
  /**
   * Changes a saved run and returns the result. When two changes overlap, the second one starts from what the first one
   * saved. Saves nothing if `change` rejects. Rejects if the run doesn't exist.
   */
  updateRun(id: string, change: (run: RunRecord) => Promise<RunRecord>): Promise<RunRecord>
  /** Without an ID, returns the latest run. */
  loadRun(this: void, id?: string): Promise<RunRecord | null>
  /** Returns up to `limit` runs, the newest first. */
  listRuns(limit: number, filter?: RunFilter): Promise<readonly RunRecord[]>
  /** Finds a branch's newest run of every story, no matter how many other runs there were since. */
  findNewestRun(branch: string): Promise<RunRecord | null>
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
   * change's `from`. Returns the ID of the commit, or null when nothing was committed. `takesBack` only changes what
   * the commit says.
   */
  updateBaselines(
    scope: BaselineScope,
    changes: readonly BaselineChange[],
    options?: { takesBack?: boolean }
  ): Promise<string | null>
  /** Finds the newest commit of the run's branch. Only a store that commits to branches itself has this. */
  findNewestCommit?(this: void, scope: BaselineScope): Promise<string | null>
}
