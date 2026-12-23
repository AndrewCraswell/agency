import type { RunRecord } from "./runRecord.ts"

/** The result of a run, ready to show. */
export interface RunSummary {
  passed: boolean
  total: number
  unchanged: number
  changed: number
  new: number
  removed: number
  /** Stories that failed in a way that isn't recorded for the main branch. */
  failed: number
  /** Stories that already fail this way on the main branch. They don't stop a run from passing. */
  knownFailures: number
  /** Stories whose captures didn't all look the same. They also count as unchanged, changed, or new. */
  unstable: number
  /** Stories with new violations, and stories where the check failed or allows no violations. */
  accessibilityFailures: number
}

/** Writes a finished run in some format. */
export interface Reporter {
  name: string
  /** Returns the path of the file it wrote. */
  write(run: RunRecord, summary: RunSummary, outputDir: string): Promise<string>
}
