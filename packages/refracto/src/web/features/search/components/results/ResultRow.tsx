import type { SearchResult } from "../../../../../review/model.ts"
import { CommitResult } from "./CommitResult.tsx"
import { ComponentResult } from "./ComponentResult.tsx"
import { ProjectResult } from "./ProjectResult.tsx"
import { PullRequestResult } from "./PullRequestResult.tsx"
import { StoryResult } from "./StoryResult.tsx"
import { TeamResult } from "./TeamResult.tsx"

export interface ResultRowProps {
  result: SearchResult
  text: string
  isOneKind: boolean
}

export function ResultRow({ result, text, isOneKind }: ResultRowProps) {
  switch (result.kind) {
    case "projects":
      return <ProjectResult found={result} text={text} isOneKind={isOneKind} />
    case "teams":
      return <TeamResult team={result.team} text={text} isOneKind={isOneKind} />
    case "pullRequests":
      return <PullRequestResult run={result.run} text={text} />
    case "commits":
      return <CommitResult run={result.run} text={text} />
    case "components":
      return <ComponentResult component={result.component} text={text} isOneKind={isOneKind} />
    case "stories":
      return <StoryResult story={result.story} picture={result.picture} text={text} isOneKind={isOneKind} />
  }
}
