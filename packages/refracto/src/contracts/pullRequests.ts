import type { PullRequestLink, RunRecord } from "./runRecord.ts"

/** One line in the list of checks on a pull request. */
export interface ReviewStatus {
  name: string
  state: "error" | "pending" | "success"
  description: string
  /** Where the line leads. */
  url: string
}

/** An image that the dashboard shows to everyone, at `/comment/<name>.svg`. */
export interface CommentImage {
  name: string
  label: string
}

export interface CommentStory {
  component: string
  name: string
  /** Its place in the review. */
  url: string
  /** What there is to review, the most urgent first. */
  tags: readonly CommentImage[]
  /** How much of the picture differs, such as `25.00%`. */
  difference: string | null
}

/** Has the addresses of its pictures. `before` is null when there is nothing to compare with. */
export interface PicturedStory extends CommentStory {
  before: string | null
  after: string
}

/**
 * What a comment says, but not how it looks. The names of stories come from the pull request, so they can hold anything,
 * such as a link or a mention. Each host has to show them as plain text.
 */
export interface ReviewComment {
  dashboardUrl: string
  /** How the run is going. `passed` means that nothing needs a review. */
  state: "capturing" | "passed" | "review" | "stopped"
  title: string
  commit: string
  /** How many stories the run has, and how many need a review. Null without results. */
  stories: { toReview: number; total: number } | null
  /** Where to go from here, such as the review or the log. */
  link: { label: string; url: string }
  /** Null while nobody can open it. */
  storybookUrl: string | null
  /** The most urgent stories that have pictures. */
  pictured: readonly PicturedStory[]
  listed: readonly CommentStory[]
  /** How many stories the list leaves out, and where to see them. */
  more: { count: number; url: string } | null
  /** Whether the list can start folded below the pictures. */
  canFoldList: boolean
  note: string | null
}

/** Shows how a run is going on its pull request. Each host has an adapter. */
export interface PullRequests {
  /** Finds the open pull request that the commit is the newest one of. */
  find(change: Pick<RunRecord, "branch" | "commit">): Promise<PullRequestLink | null>
  /** Shows a status on a commit. It takes the place of an earlier one with the same name. */
  showStatus(commit: string, status: ReviewStatus): Promise<void>
  /**
   * Writes on the pull request that the commit is the newest one of. It keeps one comment and changes it every time, so
   * that pushes don't fill the page. `isOnlyUpdate` leaves out pull requests that don't have a comment yet.
   */
  comment(
    change: Pick<RunRecord, "branch" | "commit">,
    content: ReviewComment,
    options: { isOnlyUpdate: boolean }
  ): Promise<void>
}
