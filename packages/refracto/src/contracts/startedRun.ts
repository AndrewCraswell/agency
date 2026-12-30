import type { RunRecord } from "./runRecord.ts"

/** A run that another machine is still working on. Its results come later, as a `RunRecord` with the same ID. */
export interface StartedRun extends Pick<
  RunRecord,
  "id" | "project" | "branch" | "commit" | "title" | "author" | "pullRequest" | "startedAt"
> {
  isUploadingStorybook: boolean
  /** It ended without results, for example because of a newer push. */
  hasStopped: boolean
}

/** Keeps the runs that were started, so that a dashboard can show them before they have results. */
export interface StartedRunStore {
  save(run: StartedRun): Promise<void>
  load(id: string): Promise<StartedRun | null>
  /**
   * Returns up to `limit` runs, the newest first. That includes the ones that have results by now, but none from before the
   * run `after`.
   */
  list(limit: number, after?: string): Promise<readonly StartedRun[]>
}
