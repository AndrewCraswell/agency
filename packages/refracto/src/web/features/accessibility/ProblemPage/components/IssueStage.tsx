import { useState, type ReactNode } from "react"
import type { OpenIssue, Problem } from "../../../../../review/model.ts"
import { IssueNote } from "../../../../shared/components/IssueNote/IssueNote.tsx"
import { Stage } from "../../../../shared/components/Stage/Stage.tsx"
import type { CompareView } from "../../../../shared/state/preferences.ts"

export interface IssueStageProps {
  problem: Problem
  issue: OpenIssue
  view: CompareView
  children: ReactNode
}

/** The story as it is and once it's fixed, with what people get in each. */
export function IssueStage({ problem, issue, view, children }: IssueStageProps) {
  // These outlines show where the problem is, so they start on, whatever someone chose for changes.
  const [outlinesProblem, setOutlinesProblem] = useState(true)
  const { fix, picture, rings, component, story } = issue
  const isExact = problem.kind === "size"

  return (
    <Stage
      pictures={{
        after: fix?.picture ?? picture,
        before: fix ? picture : null,
        areas: fix?.rings.map(({ box }) => box) ?? []
      }}
      label={`${component.name} ${story}`}
      view={view}
      singleLabel={fix ? undefined : "Now"}
      outlinesChanges={outlinesProblem}
      onOutlineChanges={setOutlinesProblem}
      proof={{
        labels: ["Now", "Fixed"],
        evidence: [
          { rings, tone: "bad", isExact, note: <IssueNote canPlay problem={problem} issue={issue} /> },
          {
            rings: fix?.rings ?? [],
            tone: "good",
            isExact,
            note: <IssueNote canPlay isFixed problem={problem} issue={issue} />
          }
        ]
      }}
    >
      {children}
    </Stage>
  )
}
