import type {
  AccessibilityOverview,
  Box,
  ComponentDetails,
  ComponentSummary,
  Project,
  ProjectSettings,
  ReviewSubmission,
  RunDetails,
  RunSummary,
  TeamMember
} from "./model.ts"

export interface NewComment {
  changeId: string
  shotId: string
  /** Where it points, as shares of the picture's width and height. */
  x: number
  y: number
  text: string
}

export interface AreaChoice {
  changeId: string
  shotId: string
  area: Box
  isIgnored: boolean
}

export type SignInProvider = "github" | "microsoft"

/** Everything the review app reads and does. The app's server is the same for every source. */
export interface ReviewSource {
  loadProject(): Promise<Project>
  /** The newest first. */
  listRuns(): Promise<readonly RunSummary[]>
  loadRun(id: string): Promise<RunDetails | null>
  listComponents(): Promise<readonly ComponentSummary[]>
  loadComponent(id: string): Promise<ComponentDetails | null>
  loadAccessibility(): Promise<AccessibilityOverview>
  listTeam(): Promise<readonly TeamMember[]>
  readPicture(id: string): Promise<Uint8Array | null>

  submitReview(runId: string, submission: ReviewSubmission): Promise<void>
  startRun(branch: string): Promise<{ runId: string }>
  runAgain(runId: string): Promise<{ runId: string }>
  assignReviewer(runId: string, personId: string): Promise<void>
  addComment(runId: string, comment: NewComment): Promise<void>
  resolveComment(runId: string, commentId: string): Promise<void>
  setFlaky(changeIds: readonly string[], isFlaky: boolean): Promise<void>
  setAreaIgnored(runId: string, choice: AreaChoice): Promise<void>
  invite(email: string): Promise<void>
  saveSettings(settings: ProjectSettings): Promise<void>
  signIn(provider: SignInProvider): Promise<void>
}
