import type { BlobStore } from "../contracts/blobStore.ts"
import type { RunSummary } from "../contracts/reporter.ts"
import type { StoryResult } from "../contracts/runRecord.ts"
import type { SlicedRun } from "../contracts/slicedRun.ts"
import type { RunPart } from "../engine/runParts.ts"

/** What happens while Refracto works on a project, in the order that it happens. */
export type Progress =
  | { type: "started"; project: string; branch: string }
  | { type: "building"; command: string }
  | { type: "built"; ms: number }
  /**
   * `total` is how many captures this machine takes of the run's stories and modes. `reason` says why it captures every
   * story, when it could have been fewer.
   */
  | { type: "capturing"; total: number; workers: number; stories: number; modes: number; reason: string | null }
  /** The pictures of the result are in `blobs`. */
  | { type: "storyCaptured"; result: StoryResult; blobs: BlobStore }
  /** `machines` is null when only this one captured. */
  | { type: "captured"; ms: number; environment: string; machines: number | null }
  | { type: "partSaved"; part: RunPart }
  | { type: "reported"; run: SlicedRun; blobs: BlobStore; summary: RunSummary; files: readonly string[] }
  | { type: "browsersClosing" }
  | { type: "storybookReady" }
  | { type: "nothingToSave" }

/** Tells whoever started the work how far it is. Only the command line prints. */
export interface ReportProgress {
  (this: void, progress: Exclude<Progress, { type: "reported" }>): void
  /** The reader must finish before the temporary results are removed. */
  (this: void, progress: Progress): void | Promise<void>
}
