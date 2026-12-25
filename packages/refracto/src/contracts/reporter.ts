import type { Box, RunRecord } from "./runRecord.ts"

/** What can need a review in a story, the most urgent first. */
export type ReviewReason = "failed" | "changed" | "accessibility" | "new" | "removed"

/** Hashes of the pictures that show best what to review. */
export interface PicturesToReview {
  /** The approved picture, when there is one to compare with. */
  before: string | null
  after: string
  /** What to look at. */
  areas: readonly Box[]
}

export interface StoryToReview {
  storyId: string
  title: string
  name: string
  /** The most urgent reason first. */
  reasons: readonly ReviewReason[]
  /** How much of the picture differs, from 0 to 1, in the mode where it changed the most. */
  difference: number | null
  /** Its captures didn't all look the same, or someone marked it as flaky. */
  unstable: boolean
  /** From the mode where the story changed the most. */
  pictures: PicturesToReview | null
}

/** The result of a run, ready to show. */
export interface RunSummary {
  passed: boolean
  total: number
  /** Results from an earlier run, for stories that can't have changed since. They also count below. */
  notCaptured: number
  unchanged: number
  changed: number
  new: number
  removed: number
  /** Stories that failed in a way that isn't recorded for the main branch. */
  failed: number
  /** Stories that already fail this way on the main branch. They don't stop a run from passing. */
  knownFailures: number
  /** Stories that changed or failed, but are marked as flaky. They don't stop a run from passing. */
  flaky: number
  /** Stories whose captures didn't all look the same. They also count as unchanged, changed, or new. */
  unstable: number
  /** Stories with new violations, and stories where the check failed or allows no violations. */
  accessibilityFailures: number
  /** What keeps the run from passing, the most urgent story and the largest change first. */
  toReview: readonly StoryToReview[]
}

/** Writes a finished run in some format. */
export interface Reporter {
  name: string
  /** Returns the path of the file it wrote. */
  write(run: RunRecord, summary: RunSummary, outputDir: string): Promise<string>
}
