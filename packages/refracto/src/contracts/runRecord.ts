import type { BaselineEntry, CaptureEnvironment } from "./baselines.ts"
import type { CaptureModes, Viewport } from "./captureMode.ts"
import type { IgnoredElements } from "./ignoredElements.ts"
import type { TestRecord } from "./testRecord.ts"

/** A rectangle on a screenshot in CSS pixels: left, top, width, and height. */
export type Box = readonly [left: number, top: number, width: number, height: number]

export interface StoryIdentity {
  /** The story ID and mode, for example `button--primary/dark-mobile@chrome`. */
  key: string
  storyId: string
  title: string
  name: string
  mode: string
  /** The file that defines the story, relative to the project's folder, or null when it's unknown. */
  file: string | null
  /** Whether the story has a play function. */
  hasTest: boolean
}

export type ImageComparison =
  | { status: "same" }
  | {
      status: "different"
      differentPixels: number
      totalPixels: number
      sizeChanged: boolean
      /** The parts of the image that differ. Together they cover every different pixel. */
      areas: readonly Box[]
      /** Original mask when the display groups a large number of ignored areas. */
      ignoredAreas?: readonly Box[]
    }
  /** The other image is missing from the blob store. */
  | { status: "unavailable" }

export type VisualResult =
  /** `unstable` means a second capture was needed to match the baseline. */
  | { status: "unchanged"; image: string; unstable: boolean }
  /** `unstable` means two captures in a row disagreed with each other, in this run or in an earlier one. */
  | {
      status: "changed"
      image: string
      baseline: string
      comparison: ImageComparison
      unstable: boolean
      /** The ID of the earlier run that found the story unstable, when the captures in this run agreed. */
      unstableInRun?: string
    }
  /**
   * `previous` compares with the story's newest approved image from another environment. It guides review and never
   * decides the result.
   */
  | {
      status: "new"
      image: string
      previous: {
        environment: CaptureEnvironment
        image: string
        ignored?: IgnoredElements
        comparison: ImageComparison
      } | null
      /** Two captures in a row disagreed with each other. Runs saved before new stories were captured twice don't say. */
      unstable?: boolean
    }

export interface ViolationElement {
  target: string
  html: string
  /** What axe found on this element. */
  message: string
  /** Where it is on the screenshot, or null when it isn't visible. */
  box: Box | null
  /** What axe measured, for the color contrast rules. */
  contrast: { ratio: number; required: string; foreground: string; background: string } | null
}

export interface Violation {
  rule: string
  impact: string
  help: string
  helpUrl: string
  /** Axe's own labels, such as `wcag143` for WCAG criterion 1.4.3. */
  tags: readonly string[]
  elements: readonly ViolationElement[]
}

export type AccessibilityResult =
  | {
      status: "checked"
      /** Nothing axe reads had changed, so an earlier result was used. */
      reused: boolean
      /** The story sets `a11y.test` to "error", so accepted violations fail too. */
      strict: boolean
      violations: readonly (Violation & { isNew: boolean })[]
      /**
       * The rules that nothing on the page breaks, with the number of elements each one looked at. Left out when nobody has
       * to look at the story, and in older runs.
       */
      passes?: Readonly<Record<string, number>>
    }
  | { status: "off" }
  | { status: "failed"; message: string }

export type FailureReason = "missing" | "render" | "play" | "timeout" | "browser"

export type StoryOutcome =
  | {
      status: "captured"
      /** Pixel dimensions of the named image, measured before upload. */
      pictureSize?: Viewport
      visual: VisualResult
      accessibility: AccessibilityResult
      /** The part of the image that the story draws on, or null when it draws nothing. The rest of the page is empty. */
      content: Box | null
      /** Only for a story that marks elements. The areas are places on the image in `visual`. */
      ignored?: IgnoredElements
      /** Left out when nobody has to look at the story, and in older runs. */
      test?: TestRecord
    }
  | {
      status: "failed"
      pictureSize?: Viewport
      reason: FailureReason
      message: string
      /** What the page looked like at that moment, or null when it couldn't answer. */
      image: string | null
      content: Box | null
      /** The baselines say that the story already fails this way on the main branch. Older runs don't say. */
      isKnown?: boolean
      /** An earlier environment has something approved for the story, although this one doesn't. Older runs don't say. */
      hasEarlierBaseline?: boolean
      /** Set when the story's test had started. Older runs don't have it. */
      test?: TestRecord
    }
  /** The story has a baseline but is no longer in the Storybook. */
  | { status: "removed" }

export type Decision = "accepted" | "rejected"

export interface StoryResult extends StoryIdentity {
  durationMs: number
  /** Only for a story that chose another screen than the one of its mode. */
  viewport?: Viewport
  /**
   * The commit whose run captured this story, when this run didn't. Nothing that the story loads has changed since, so
   * the result is from that run.
   */
  unchangedSince?: string
  /** The baseline this result was compared with. */
  baseline: BaselineEntry | null
  /** The number of failing elements for each rule that was accepted before this run, here or in another environment. */
  acceptedViolations: Readonly<Record<string, number>>
  /** Someone marked the story as flaky, in the baselines or since this run. */
  isFlaky?: boolean
  outcome: StoryOutcome
  decisions: {
    image: Decision | null
    violations: Decision | null
    /** Set once the baselines say how the story fails now, or that it no longer does. */
    failure?: "accepted"
  }
  /** What was accepted but isn't in the baselines yet, because the review rejected something else. */
  heldApprovals?: readonly ("image" | "violations")[]
  /** Why someone ignores each new violation, by rule. */
  ignoreReasons?: IgnoreReasons
}

export type IgnoreReasons = Readonly<Record<string, string>>

/** What axe says about a rule, once for every story that passes it. */
export type RuleDetails = Pick<Violation, "help" | "tags">

export interface Author {
  name: string
  email: string
}

/** What a person sent when they finished reviewing a run. */
export interface RunReview {
  reviewer: Author | null
  submittedAt: string
  note: string
}

/** What one person said about a run that several people can review. */
export interface RunAnswer extends RunReview {
  /** Their account, because an address can change. */
  personId: string
  /** Null while they haven't decided on everything. */
  verdict: "approved" | "rejected" | null
  /** Whether an optional reviewer asked for changes. That holds nothing up, so the pictures don't know about it. */
  isOpinion?: true
  /** What they decided themself, by the key of each result. The run's results say what comes out of everyone's decisions. */
  decisions: Readonly<Record<string, OwnDecisions>>
}

/** What one person decided about a result. */
export interface OwnDecisions {
  image?: Decision
  violations?: Decision
  /** Only in the first run of a project, where the way that a story fails can be recorded. */
  failure?: "accepted"
  /** Why they ignore each new violation, by rule. */
  ignoreReasons?: IgnoreReasons
}

/** What a story's result says about decisions. */
export type StoryDecisions = Pick<StoryResult, "decisions" | "heldApprovals" | "ignoreReasons">

/** The approved parts of each result, by its key. */
export type UnownedApprovals = Readonly<Record<string, readonly ("image" | "violations")[]>>

/** How a run was before someone reviewed it, so that they can take the review back. */
export interface BeforeReview {
  /** What someone else had sent before. */
  review: RunReview | null
  /** Only the results that the review changed, by key. */
  results: Readonly<Record<string, StoryDecisions>>
  /** Whose answer it was, when several people can review the run. */
  personId?: string
  /** What the same person had answered before. Someone else can have answered in between. */
  answer?: RunAnswer
  /** What was approved without anyone's answer, such as before several people could review the run. */
  unowned?: UnownedApprovals
}

/** The width and height of pictures in pixels, by hash. */
export type PictureSizes = Readonly<Record<string, readonly [width: number, height: number]>>

export interface PullRequestLink {
  number: number
  url: string
  title: string
}

export interface RunRecord {
  formatVersion: 1
  id: string
  project: string
  branch: string
  commit: string
  /** What the commit is about, or the title of the pull request that it merges. Null outside a git repository. */
  title: string | null
  /** Who wrote the commit. */
  author: Author | null
  /** The one that the branch is in. Only a run in the dashboard knows it. */
  pullRequest?: PullRequestLink | null
  startedAt: string
  /** From the start until every result was ready. Closing the browsers afterward isn't included. */
  captureMs: number
  workers: number
  environment: CaptureEnvironment
  modes: CaptureModes
  /** Hosts outside the Storybook that stories loaded files from. */
  externalHosts: readonly string[]
  /** The ones among them that a file didn't load from, or not in time, so some stories may be missing a font or an image. */
  unreachableHosts: readonly string[]
  /**
   * The names of the stories that someone asked for, when the run captured only those. It then says nothing about the rest
   * of the project, and never counts as a run of it.
   */
  onlyStories?: readonly string[]
  results: readonly StoryResult[]
  /** Older runs don't have it. A review reads the size from the picture itself when it isn't here. */
  pictureSizes?: PictureSizes
  /** The pictures that weren't in the blob store when the run was saved, so a review doesn't look for them. */
  missingPictures?: readonly string[]
  /** The rules that stories in this run pass. A rule that a story brings itself isn't here. */
  passedRules?: Readonly<Record<string, RuleDetails>>
  /**
   * Approvals of a project's first pictures that left something open, the oldest first. They aren't the review, which only
   * comes once nothing is open.
   */
  earlyApprovals?: readonly RunReview[]
  /** Whether its pull request was merged or closed before anyone answered the run, so nobody has to review it anymore. */
  isClosed?: boolean
  /** Null until someone submits a review, and while a required reviewer hasn't answered. */
  review: RunReview | null
  /** What each person said, the last one at the end. Only where several people can review a run. */
  answers?: readonly RunAnswer[]
  /** Only while there is a review that its reviewer can take back. */
  beforeReview?: BeforeReview
  /** The commits that brought decisions about this run to its branch. Taking a review back isn't one of them. */
  decisionCommits?: readonly string[]
}
