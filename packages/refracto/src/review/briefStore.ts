import type { RunFilter } from "../contracts/recordStore.ts"
import type { RunAnswer, RunRecord, RunReview } from "../contracts/runRecord.ts"
import type { Change, RunSummary } from "./model.ts"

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

/** Finds runs without reading their results. Runs of named stories are never in it, because no list has them. */
export interface BriefStore {
  find(this: void, limit: number, filter?: BriefFilter): Promise<BriefPage>
}
