import type { RunSummary } from "../contracts/reporter.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import type { RunPart } from "../engine/runParts.ts"

/** What happens while Refracto works on a project, in the order that it happens. */
export type Progress =
  | { type: "building"; command: string }
  | { type: "built"; ms: number }
  /** `reason` says why it captures every story, when it could have been fewer. */
  | { type: "capturing"; total: number; workers: number; reason: string | null }
  | { type: "storyCaptured" }
  /** `machines` is null when only this one captured. */
  | { type: "captured"; ms: number; environment: string; machines: number | null }
  | { type: "partSaved"; part: RunPart }
  | { type: "reported"; run: RunRecord; summary: RunSummary; files: readonly string[] }
  | { type: "browsersClosing" }
  | { type: "storybookReady" }
  | { type: "nothingToSave" }

/** Tells whoever started the work how far it is. Only the command line prints. */
export type ReportProgress = (progress: Progress) => void
