import type { BaselineEntry, CaptureEnvironment } from "./baselines.ts"

export interface StoryIdentity {
  /** The story ID and mode, for example `button--primary/dark-mobile`. */
  key: string
  storyId: string
  title: string
  name: string
  mode: string
}

export type ImageComparison =
  | { status: "same" }
  | {
      status: "different"
      differentPixels: number
      totalPixels: number
      sizeChanged: boolean
      /** Hash of an image that marks the differences. */
      diffImage: string
    }
  /** The other image is missing from the blob store. */
  | { status: "unavailable" }

export type VisualResult =
  /** `unstable` means a second capture was needed to match the baseline. */
  | { status: "unchanged"; image: string; unstable: boolean }
  /** `unstable` means two captures in a row disagreed with each other. */
  | { status: "changed"; image: string; baseline: string; comparison: ImageComparison; unstable: boolean }
  /**
   * `previous` compares with the story's newest approved image from another environment. It guides review and never
   * decides the result.
   */
  | {
      status: "new"
      image: string
      previous: { environment: CaptureEnvironment; image: string; comparison: ImageComparison } | null
    }

export interface Violation {
  rule: string
  impact: string
  help: string
  helpUrl: string
  elements: readonly { target: string; html: string }[]
}

export type AccessibilityResult =
  | {
      status: "checked"
      /** Nothing axe reads had changed, so an earlier result was used. */
      reused: boolean
      /** The story sets `a11y.test` to "error", so accepted violations fail too. */
      strict: boolean
      violations: readonly (Violation & { isNew: boolean })[]
    }
  | { status: "off" }
  | { status: "failed"; message: string }

export type FailureReason = "missing" | "render" | "play" | "timeout" | "browser"

export type StoryOutcome =
  | { status: "captured"; visual: VisualResult; accessibility: AccessibilityResult }
  | { status: "failed"; reason: FailureReason; message: string }
  /** The story has a baseline but is no longer in the Storybook. */
  | { status: "removed" }

export type Decision = "accepted" | "rejected"

export interface StoryResult extends StoryIdentity {
  durationMs: number
  /** The baseline this result was compared with. */
  baseline: BaselineEntry | null
  /** The number of failing elements for each rule that was accepted before this run, here or in another environment. */
  acceptedViolations: Readonly<Record<string, number>>
  outcome: StoryOutcome
  decisions: { image: Decision | null; violations: Decision | null }
}

export interface RunRecord {
  formatVersion: 1
  id: string
  project: string
  branch: string
  commit: string
  startedAt: string
  /** From the start until every result was ready. Closing the browsers afterward isn't included. */
  captureMs: number
  workers: number
  environment: CaptureEnvironment
  /** Hosts outside the Storybook that stories loaded files from. */
  externalHosts: readonly string[]
  results: readonly StoryResult[]
}
