/*
 * What the review app shows. The review server builds these from saved runs, and the app never sees a run record. A field
 * that Refracto can't fill yet is null or empty, and docs/remaining-work.md says what it needs.
 */
import type { Box } from "../contracts/runRecord.ts"

export type { Box }

export interface Picture {
  url: string
  /** Size in CSS pixels. */
  width: number
  height: number
  /** How many image pixels there are for each CSS pixel. */
  scale: number
  /** The page color the picture was taken on. */
  background: string
  /** The part to show, when the rest of the picture is an empty page. */
  content?: Box
}

export interface Person {
  id: string
  name: string
  email: string | null
}

/** A theme at one screen size. */
export interface Mode {
  id: string
  theme: string
  width: number
  height: number
  storyCount: number
}

export interface ProjectSettings {
  /** The smallest share of a picture that counts as a change, as a percentage. */
  ignoreBelowPercent: number
  /** How many of the last 50 runs a story has to change in on its own before it counts as flaky. */
  flakyAfterRuns: number | null
  blocksNewIssues: boolean
}

export interface SavedStorybook {
  url: string
  /** The run it was built for. */
  runId: string
}

export interface Project {
  name: string
  /** The person who is reviewing. */
  me: Person
  storyCount: number
  screenshotCount: number
  componentCount: number
  modes: readonly Mode[]
  /** The project's folder on the computer that runs the review server. */
  folder: string
  /** Where the modes are defined, relative to the folder. Null when the project uses the defaults. */
  configFile: string | null
  /** The run that the library and the accessibility page show, or null before the first one. */
  mainRunId: string | null
  /** The last Storybook that Refracto built, which is the only one it keeps. */
  storybook: SavedStorybook | null
  settings: ProjectSettings
}

export type Verdict = "approved" | "rejected"

export type RunOutcome = "capturing" | "review" | "unchanged" | "rejected" | "approved" | "failed"

export interface StyleChange {
  property: string
  from: string
  to: string
  /** The part of the component that changed, if it isn't the component itself. */
  part: string | null
}

/** One comparison: a story in one mode, or one example of a change that many stories share. */
export interface Shot {
  id: string
  /** The story it shows, as Storybook names it. */
  storyId: string
  /** The story's file, relative to the project's folder. */
  file: string | null
  modeId: string
  /** The mode's theme and screen size. */
  label: string
  /** The component's name, when the shot is an example of a wider change. */
  example: string | null
  after: Picture | null
  before: Picture | null
  /** Set when it has an approved picture that isn't on this computer, so that nobody takes it for a new story. */
  isBeforeMissing?: boolean
  isChanged: boolean
  /** The story or its test failed in this mode, so a picture that was never compared isn't a finished one. */
  hasFailed: boolean
  /** How much of the picture changed, or null when there is nothing to compare with. */
  percent: number | null
  areas: readonly Box[]
  /** Null when Refracto didn't record any styles. */
  styles: readonly StyleChange[] | null
}

export type IssueLevel = "Critical" | "Serious" | "Moderate"

/** One accessibility problem in one story. */
export interface Issue {
  id: string
  number: number
  title: string
  rule: string
  level: IssueLevel
  element: string
  standard: string
  advice: string
  isNew: boolean
  /** Set when someone already accepted a new issue, such as in the terminal. */
  isAccepted?: boolean
  /** False when the story allows no issues, or the check itself failed. */
  canAccept: boolean
  /** Where it is on each of the story's shots, by shot ID. */
  boxes: Readonly<Record<string, readonly Box[]>>
}

export interface TestStep {
  label: string
  status: "passed" | "failed" | "skipped"
  durationMs: number | null
}

export interface TestResult {
  failedCount: number
  /** Empty when Refracto only knows whether the whole test passed. */
  steps: readonly TestStep[]
  message: { title: string; details: string } | null
}

/** Why Refracto couldn't take a story's picture. A failed interaction test isn't one of these. */
export interface StoryFailure {
  /** A few words for a card, such as "Didn’t render". */
  label: string
  title: string
  details: string
}

/** One thing to decide on: a story in all its modes, or one change that many screenshots share. */
export interface Change {
  id: string
  /** The component's name, or what changed when many screenshots share it. */
  title: string
  /** The story's name, or the old and new value. */
  subtitle: string
  /** The component's group, which gives it its color. */
  kind: string
  status: "changed" | "new" | "removed"
  shots: readonly Shot[]
  verdict: Verdict | null
  /** How many stories or screenshots the decision covers. */
  size: number
  /** Set when many screenshots share the change, such as "14 components". */
  spread: string | null
  issues: readonly Issue[]
  /** False for a story that only fails the way it already does on the main branch, so that nobody has to look at it. */
  needsDecision: boolean
  /** The failure below is already on the main branch, so it doesn't hold back an approval. */
  failsOnMain: boolean
  /** Set when the story itself failed, before any test could. */
  failure: StoryFailure | null
  /** The result of the story's interaction test, or null if it has none or never got to it. */
  test: TestResult | null
  /** Set when the story is known to change on its own, so it doesn't hold up a review. */
  flaky: { evidence: string | null } | null
  /** Two pictures of it didn't match each other, in this run or in an earlier one with the same baseline. */
  isUnstable: boolean
  /** It changed, but its approved picture isn't on this computer. Nobody can approve what they can't compare. */
  isUncompared: boolean
  owner: Person | null
}

export interface Comment {
  id: string
  changeId: string
  shotId: string
  /** Where it points, as shares of the picture's width and height. */
  x: number
  y: number
  author: Person
  createdAt: string
  text: string
}

export interface RunSummary {
  id: string
  title: string
  branch: string
  isOnMain: boolean
  pullRequest: { number: number; url: string | null } | null
  author: Person | null
  reviewer: Person | null
  outcome: RunOutcome
  startedAt: string
  /** Something to know before reviewing, or why there is nothing to review. */
  note: string | null
  /** What `size` and the counts below measure. */
  unit: "story" | "screenshot"
  counts: {
    /** Stories or screenshots that changed. */
    changed: number
    approved: number
    rejected: number
    /** Changes that still need a decision, and changes that have one. */
    open: number
    decided: number
    /** Everything the run captured. */
    total: number
  }
  /** The few changes that show best what the run is about, those that need a decision first. */
  preview: readonly Change[]
}

export interface CaptureProgress {
  done: number
  total: number
  secondsLeft: number | null
  pictures: readonly { id: string; kind: string; picture: Picture | null }[]
}

export interface RunFailure {
  title: string
  explanation: string
  log: readonly { text: string; isError: boolean }[]
}

export interface RunDetails extends RunSummary {
  /** Every story to decide on, and those that already fail on the main branch, which the counts leave out. */
  changes: readonly Change[]
  comments: readonly Comment[]
  progress: CaptureProgress | null
  failure: RunFailure | null
}

export interface ComponentReference {
  id: string
  name: string
  kind: string
  picture: Picture | null
  owner: Person | null
}

export interface ComponentSummary extends ComponentReference {
  storyCount: number
  issueCount: number
  hasFlakyStory: boolean
  isInReview: boolean
  /** When a change to it was last approved. */
  changedAt: string | null
}

export interface ComponentStory {
  id: string
  name: string
  isFlaky: boolean
  file: string | null
  /** Its approved pictures by mode ID. */
  pictures: Readonly<Record<string, Picture>>
}

export interface ComponentVersion {
  id: string
  title: string
  author: Person | null
  approvedAt: string
  shot: Shot
}

export interface ComponentDetails extends ComponentSummary {
  modes: readonly Mode[]
  stories: readonly ComponentStory[]
  versions: readonly ComponentVersion[]
  openChange: { runId: string; changeId: string } | null
}

/** What kind of problem it is, which decides how the app draws it. */
export type ProblemKind = "contrast" | "speech" | "size" | "keys" | "link" | "order" | "heading" | "other"

/** Where a problem is on a picture, with a short label when the order or level matters. */
export interface Ring {
  box: Box
  label: string | null
}

export interface IssueFix {
  file: string
  remove: string
  add: string
  /** What people get once it's fixed, such as "7.23:1" or what a screen reader says. */
  result: string
  picture: Picture
  rings: readonly Ring[]
  /** Whether the fix changes how the story looks. */
  isVisible: boolean
}

/** One problem in one story that is open on the main branch. */
export interface OpenIssue {
  id: string
  storyId: string
  story: string
  file: string | null
  component: ComponentReference
  rule: string
  html: string
  picture: Picture
  rings: readonly Ring[]
  /** What people get today, such as "3.79:1" or what a screen reader says. */
  result: string | null
  fix: IssueFix | null
}

export interface Problem {
  id: string
  title: string
  level: IssueLevel
  kind: ProblemKind
  affects: string
  standard: string
  need: string
  url: string
  /** One edit fixes every place. */
  isShared: boolean
  /** The text color today and once it's fixed. */
  colors: { now: { color: string; label: string }; fixed: { color: string; label: string } } | null
  issues: readonly OpenIssue[]
}

export interface AccessibilityOverview {
  /** The worst first. */
  problems: readonly Problem[]
  /** The issues whose pictures introduce the first problem. */
  featuredIssueIds: readonly string[]
  /** How many issues were open at the end of each week, the oldest first. */
  openByWeek: readonly { week: string; count: number }[]
  /** New issues that a review is holding back. */
  stopped: {
    count: number
    runId: string
    runTitle: string
    changeId: string
    kind: string
    picture: Picture
    boxes: readonly Box[]
  } | null
}

export interface TeamMember {
  person: Person
  components: readonly ComponentReference[]
  minutesPerReview: number | null
}

export interface SearchResults {
  runs: readonly { id: string; title: string }[]
  changes: readonly { runId: string; changeId: string; name: string }[]
  components: readonly { id: string; name: string }[]
}

/** Everything a reviewer sends when they finish a run. */
export interface ReviewSubmission {
  verdicts: Readonly<Record<string, Verdict>>
  /** Why each new issue was accepted, by change ID and then issue ID. */
  acceptedIssues: Readonly<Record<string, Readonly<Record<string, string>>>>
  note: string
}
