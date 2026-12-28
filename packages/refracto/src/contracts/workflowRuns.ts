import type { Author, RunRecord } from "./runRecord.ts"

/** A branch, and its newest commit. */
export interface BranchTip {
  name: string
  isMain: boolean
  title: string
  author: Author | null
  committedAt: string
}

/** What is known about a run before it has results. Its ID is the one that its results will have, too. */
export type NewRun = Pick<RunRecord, "id" | "branch" | "commit" | "title" | "author" | "startedAt">

/**
 * "notAllowed" says that Refracto itself lacks a permission, which someone who runs the repository can give. "refused" comes
 * with a sentence for people.
 */
export type RunAgainResult =
  | { kind: "started"; run: NewRun }
  | { kind: "notAllowed" }
  | { kind: "refused"; message: string }

/** "noTrigger" says that the workflow on this branch doesn't let anyone start it by hand. */
export type StartWorkflowResult = RunAgainResult | { kind: "noTrigger" }

/** Starts runs in one repository. The service names the token's owner as the one who did it. */
export interface WorkflowRuns {
  /**
   * Finds branches by a part of their name. Without one, these are the branches that someone pushed to last. The main branch
   * comes first.
   */
  findBranches(text: string): Promise<BranchTip[]>
  /** Starts a workflow file, such as `.github/workflows/refracto.yml`, for the newest commit of a branch. */
  start(path: string, branch: string): Promise<StartWorkflowResult>
  /** Does everything again that this run did, with the same commit. */
  startAgain(runId: string): Promise<RunAgainResult>
}
