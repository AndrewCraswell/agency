import type { RunRecord } from "./runRecord.ts"

/** The result of a run, ready to show. */
export interface RunSummary {
  passed: boolean
  total: number
  unchanged: number
  changed: number
  new: number
  removed: number
  failed: number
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
