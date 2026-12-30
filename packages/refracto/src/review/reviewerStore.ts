import type { RunRecord } from "../contracts/runRecord.ts"
import type { ReviewerChoice } from "./source.ts"

/** Someone who was asked to review a run. */
export interface AskedReviewer {
  /** Their account, which their answers have too. */
  personId: string
  name: string
  isOptional: boolean
  /** Null when nobody knows anymore. */
  askedBy: { id: string; name: string } | null
}

export type ReviewedRun = Pick<RunRecord, "branch" | "id" | "pullRequest" | "title">

/** The run to ask someone about. */
export interface AskedRun extends ReviewedRun {
  /** How many stories it changes. */
  storyCount: number
}

/** Keeps who was asked to review the runs of one project, for the person who is looking. */
export interface ReviewerStore {
  /** The account of the person who is looking. */
  myId: string
  /** Who was asked, by the ID of each run. Those of a pull request stay the same after another push. */
  list(this: void, runs: readonly ReviewedRun[]): Promise<ReadonlyMap<string, readonly AskedReviewer[]>>
  /** Rejects for someone who can't review the project. */
  check(this: void, personId: string): Promise<void>
  /** Saves all of them, or none. */
  save(this: void, run: AskedRun, choice: ReviewerChoice): Promise<void>
  remove(this: void, run: ReviewedRun, personIds: readonly string[]): Promise<void>
  /** Rejects when this person can't approve. A change to the reviewers can end the wait of an approval. */
  checkApprover(this: void): Promise<void>
}
