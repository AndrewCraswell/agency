import type { CaptureEnvironment } from "../contracts/baselines.ts"
import type { StoryResult } from "../contracts/runRecord.ts"
import type { PlannedStory } from "./captureStories.ts"
import type { StoryTrace } from "./storyTrace.ts"

/** Whoever captures the stories of a run: the browsers of this machine, or a farm. */
export interface CaptureCrew {
  environment: CaptureEnvironment
  /** Null when nobody can tell whether later captures would draw the same way. */
  rendererId: string | null
  /** How many of so many stories it captures at once. */
  countWorkers(stories: number): number
  capture(stories: readonly PlannedStory[], options: CaptureOptions): Promise<CrewResults>
  close(): Promise<void>
}

export interface CaptureOptions {
  /** More stories, which the run still has to find out. A farm starts with the others in the meantime. */
  rest: Promise<readonly PlannedStory[]> | null
  /** Gets each result as soon as it is there, but none before `rest` is known. */
  onResult?(this: void, result: StoryResult): void
}

export interface CrewResults {
  results: readonly StoryResult[]
  /** What each story loaded, by its key. */
  traces: ReadonlyMap<string, StoryTrace>
  /** The paths of the Storybook's files that any page asked for. */
  requestedFiles: ReadonlySet<string>
}
