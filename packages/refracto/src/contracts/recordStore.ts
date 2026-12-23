import type { BaselineChange, BaselineManifest, BaselineScope } from "./baselines.ts"
import type { RunRecord } from "./runRecord.ts"

/** Keeps run records and approved baselines. */
export interface RecordStore {
  name: string
  saveRun(run: RunRecord): Promise<void>
  /** Without an ID, returns the latest run. */
  loadRun(id?: string): Promise<RunRecord | null>
  /** Returns up to `limit` runs, the newest first. */
  listRuns(limit: number): Promise<readonly RunRecord[]>
  loadBaselines(scope: BaselineScope): Promise<BaselineManifest | null>
  /** Finds the project's baselines from other environments with the same operating system and browser, newest first. */
  findPreviousBaselines(scope: BaselineScope): Promise<readonly BaselineManifest[]>
  /**
   * Applies every change or none, and loses nothing when two updates overlap. Rejects if an entry no longer matches the
   * change's `from`.
   */
  updateBaselines(scope: BaselineScope, changes: readonly BaselineChange[]): Promise<void>
}
