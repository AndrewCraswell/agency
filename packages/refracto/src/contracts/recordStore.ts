import type { BaselineChange, BaselineManifest, BaselineScope } from "./baselines.ts"
import type { RunRecord } from "./runRecord.ts"

/** Keeps run records and approved baselines. */
export interface RecordStore {
  name: string
  saveRun(run: RunRecord): Promise<void>
  /** Without an ID, returns the latest run. */
  loadRun(id?: string): Promise<RunRecord | null>
  loadBaselines(scope: BaselineScope): Promise<BaselineManifest | null>
  /** Finds the project's newest baselines from another environment with the same operating system and browser. */
  findPreviousBaselines(scope: BaselineScope): Promise<BaselineManifest | null>
  /** Applies every change or none. Rejects if an entry no longer matches the change's `from`. */
  updateBaselines(scope: BaselineScope, changes: readonly BaselineChange[]): Promise<void>
}
