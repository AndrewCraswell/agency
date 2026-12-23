import type { OpenIssue, Problem } from "../../../../../review/model.ts"
import { PictureList } from "../../../../shared/components/PictureList/PictureList.tsx"

export interface IssueListProps {
  problems: readonly Problem[]
  current: OpenIssue
  onOpen: (problemId: string, issueId: string) => void
}

/** Every open issue, under the problem it belongs to. */
export function IssueList({ problems, current, onOpen }: IssueListProps) {
  return (
    <PictureList
      label="Issues"
      searchLabel="Find an issue"
      groups={problems.map((problem) => ({
        id: problem.id,
        label: problem.title,
        items: problem.issues.map((issue) => ({
          id: issue.id,
          picture: issue.picture,
          kind: issue.component.kind,
          title: issue.component.name,
          subtitle: issue.story,
          isCurrent: issue === current,
          onOpen: () => onOpen(problem.id, issue.id)
        }))
      }))}
    />
  )
}
