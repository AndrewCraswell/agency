import type { BrowserName, OperatingSystem } from "./captureRunner.ts"

/** Where a capture ran. Two machines share an ID only when they draw the test page identically. */
export interface CaptureEnvironment {
  id: string
  os: OperatingSystem
  browser: BrowserName
  browserVersion: string
}

export interface BaselineEntry {
  /** Hash of the approved image, or null when only violations have been accepted. */
  image: string | null
  /** The number of failing elements accepted for each accessibility rule. */
  violations: Readonly<Record<string, number>>
}

export interface BaselineManifest {
  environment: CaptureEnvironment
  /** Set once, when the environment's first baseline is accepted. */
  createdAt: string
  /** Entries by story and mode, for example `button--primary/dark-mobile`. */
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
