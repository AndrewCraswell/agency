import type { BrowserName, OperatingSystem } from "./captureRunner.ts"
import type { IgnoredElements } from "./ignoredElements.ts"
import type { FailureReason } from "./runRecord.ts"

/** Where a capture ran. Two machines share an ID only when they draw the test page identically. */
export interface BrowserEnvironment {
  id: string
  os: OperatingSystem
  browser: BrowserName
  browserVersion: string
}

export interface CaptureEnvironment extends BrowserEnvironment {
  /** For a run with several browsers, the individual environments in a stable order. */
  browsers?: readonly BrowserEnvironment[]
}

/** How a story already fails on the main branch. */
export interface RecordedFailure {
  reason: FailureReason
  /** The error, without details that differ from run to run. */
  message: string
}

export interface BaselineEntry {
  /** Hash of the approved image, or null when nobody has approved one. */
  image: string | null
  /** Only for an approved image with marked elements. */
  ignored?: IgnoredElements
  /** The number of failing elements accepted for each accessibility rule. */
  violations: Readonly<Record<string, number>>
  /** Only for a story that already fails on the main branch. The same failure doesn't block other branches. */
  failure?: RecordedFailure
  /** Only for a story that someone marked as flaky. A changed picture or a failure in it doesn't block a merge. */
  flaky?: true
}

export interface BaselineManifest {
  environment: CaptureEnvironment
  /** Set once, when the environment's first baseline is accepted. */
  createdAt: string
  /** Entries by story and mode, for example `button--primary/dark-mobile@chrome`. */
  entries: Readonly<Record<string, BaselineEntry>>
}

/** Identifies one set of baselines. A store whose files live in git can ignore the branch and commit. */
export interface BaselineScope {
  project: string
  branch: string
  commit: string
  environment: CaptureEnvironment
}

/** `from` is the entry being replaced, so a store can refuse an approval that is out of date. */
export interface BaselineChange {
  key: string
  from: BaselineEntry | null
  to: BaselineEntry | null
}
