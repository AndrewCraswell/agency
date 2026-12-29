import type {
  Change,
  ComponentDetails,
  Issue,
  Notice,
  NamedPart,
  PassedRule,
  Picture,
  Problem,
  Project,
  Reviewer,
  RunDetails,
  Shot,
  Someone,
  PeopleGroupDetails,
  TestResult
} from "../src/review/model.ts"
import type { DemoConversation } from "./demoConversations.ts"

export type DemoRun = Omit<
  RunDetails,
  | "browser"
  | "canChangeReview"
  | "changes"
  | "commit"
  | "comparedWith"
  | "counts"
  | "isFirst"
  | "isOnMain"
  | "neededApprovals"
  | "notCaptured"
  | "preview"
  | "replacedBy"
  | "reviewers"
  | "rules"
  | "storybook"
  | "storyCount"
> & { changes: readonly DemoChange[] }

export type DemoChange = Omit<Change, "failsOnMain" | "failure" | "issues" | "needsDecision" | "shots"> & {
  issues: readonly DemoIssue[]
  shots: readonly DemoShot[]
  test: TestResult | null
}

/** In the demo, an issue is the same in every mode that has it. */
export type DemoIssue = Omit<Issue, "reasons" | "states"> & { isNew: boolean; ignoreReason?: string }

/** Its mode's name and size are those of the project's mode. */
export type DemoShot = Omit<
  Shot,
  "checkOffBy" | "hasFailed" | "modeName" | "modeSize" | "parts" | "passedRules" | "test" | "toDecide"
>

export type DemoNotice = Omit<Notice, "about" | "conversation" | "project" | "run" | "text"> & {
  runId: string
  conversationId: string | null
}

export type DemoComponent = Omit<ComponentDetails, "hasFlakyStory" | "openChange" | "stories"> & {
  stories: { id: string; name: string; file: string; pictures: Record<string, Picture> }[]
}

export interface DemoProject {
  now: string
  project: Project
  flakyEvidence: Record<string, string>
  runs: DemoRun[]
  components: DemoComponent[]
  problems: Problem[]
  featuredIssueIds: string[]
  openByWeek: { week: string; count: number }[]
  team: { person: { id: string; name: string; email: string }; components: string[]; minutesPerReview: number }[]
  rules: Record<string, PassedRule & { elementCount: number }>
}

interface Activity {
  reviewers: Record<string, Reviewer[]>
  conversations: DemoConversation[]
  notices: DemoNotice[]
}

export interface Collaboration extends Activity {
  people: Someone[]
  groups: PeopleGroupDetails[]
  parts: Record<string, NamedPart[]>
}

export interface Crowd extends Activity {
  runs: DemoRun[]
}
