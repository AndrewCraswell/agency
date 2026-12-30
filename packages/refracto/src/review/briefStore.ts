import type { RunFilter } from "../contracts/recordStore.ts"
import type { RunAnswer, RunRecord, RunReview } from "../contracts/runRecord.ts"
import type { AccessibilityOverview, Change, Picture, RunSummary, Shot, StoryOutline } from "./model.ts"

/** What lists show of a run. It stays small, however many results the run has. */
export interface RunBrief extends Pick<
  RunRecord,
  | "author"
  | "branch"
  | "captureMs"
  | "commit"
  | "decisionCommits"
  | "environment"
  | "id"
  | "isClosed"
  | "pullRequest"
  | "review"
  | "startedAt"
  | "title"
> {
  /** What each person said, without their single decisions. */
  answers?: readonly Omit<RunAnswer, "decisions">[]
  /** The reviews that approved something, also those from before the last one. */
  approvals: readonly RunReview[]
  /** Something to know before reviewing. */
  note: string | null
  /** How many accessibility issues were open in the project once this run was there. */
  openIssueCount: number
  /** The new accessibility issues that the run holds back. Null once nobody has to look at it anymore. */
  stopped: Omit<NonNullable<AccessibilityOverview["stopped"]>, "runId" | "runTitle"> | null
  /** Only for a run from before the project had any approved pictures. */
  firstPictures?: {
    isApproved: boolean
    /** The first approval, also when something was left open for the review. */
    approval: RunReview | null
  }
  /** The run as everyone's decisions make it. */
  view: RunView
  /** Only while people still decide, because each of them sees what they decided themself. */
  ownViews?: {
    /** For whoever hasn't decided anything. */
    others: RunView
    /** By the account of each person who has started. */
    byPerson: Readonly<Record<string, RunView>>
  }
}

/** What decisions change about a run in a list. */
export interface RunView extends Pick<RunSummary, "counts" | "storyCount"> {
  /** Some approvals wait for someone else, so they don't count yet. */
  isHeldBack: boolean
  preview: readonly Change[]
}

export interface BriefFilter extends RunFilter {
  /** What the ID of the commit starts with. */
  commit?: string | undefined
  /** A part of the author's name, or their whole address. */
  author?: string | undefined
}

export interface BriefPage {
  /** The newest first. There can be fewer than asked for, although more of them match. */
  briefs: readonly RunBrief[]
  /** The ID to go on before, or null after the last run. */
  next: string | null
}

/** What a run does to one component. */
export interface ComponentChange {
  componentId: string
  /** What someone still has to look at. Null when the run has an answer, or nothing left to decide about the component. */
  waiting: {
    /** The first of its stories that the run changes. */
    changeId: string
    /** Those that nobody has decided on. */
    stories: readonly WaitingStory[]
  } | null
  /** The first change to it that someone approved. */
  approved: { at: string; shot: Shot } | null
}

export interface WaitingStory extends Omit<StoryOutline, "openChange"> {
  picture: Picture | null
}

/** A story that waits in one of the runs. */
export interface StoryInReview extends WaitingStory {
  runId: string
}

/** A component that waits in one of the runs. */
export interface ComponentInReview {
  runId: string
  componentId: string
  changeId: string
}

export interface ApprovedChange {
  run: Pick<RunBrief, "author" | "branch" | "id" | "pullRequest" | "title">
  at: string
  shot: Shot
}

/**
 * Finds runs, and what they change, without reading their results. Runs of named stories are never in it, because no list
 * has them.
 */
export interface BriefStore {
  /** Also brings what the functions below know up to date, for the runs that it returns. */
  find(this: void, limit: number, filter?: BriefFilter): Promise<BriefPage>
  /** Lists the components that wait in these runs, those of the newest run first. */
  listWaiting(this: void, runIds: readonly string[]): Promise<readonly ComponentInReview[]>
  /** Lists the stories that wait in these runs, those of the newest run first. */
  listWaitingStories(this: void, runIds: readonly string[]): Promise<readonly StoryInReview[]>
  /** Finds when a change to each of these components was last approved. */
  findChangeDates(this: void, componentIds: readonly string[]): Promise<ReadonlyMap<string, string>>
  /** Lists the approved changes to a component, the newest first. */
  listApproved(this: void, componentId: string, limit: number): Promise<readonly ApprovedChange[]>
  /**
   * Finds how many issues were open in the newest run of these branches before each of the IDs. It is null where there is no
   * such run.
   */
  countOpenIssues(
    this: void,
    branches: readonly string[],
    before: readonly string[]
  ): Promise<readonly (number | null)[]>
}
