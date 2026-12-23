import type { ReactNode } from "react"
import type { OpenIssue, Problem } from "../../../../../review/model.ts"
import { IssueNote } from "../../../../shared/components/IssueNote/IssueNote.tsx"
import { Stage } from "../../../../shared/components/Stage/Stage.tsx"
import { useSetting } from "../../../../shared/hooks/useSetting.ts"
import type { CompareView } from "../../../../shared/state/preferences.ts"

export interface IssueStageProps {
  problem: Problem
  issue: OpenIssue
  view: CompareView
  children: ReactNode
}

/** The story as it is and once it's fixed, with what people get in each. */
export function IssueStage({ problem, issue, view, children }: IssueStageProps) {
  const [outlinesChanges, setOutlinesChanges] = useSetting("outlinesChanges")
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
      outlinesChanges={outlinesChanges}
      onOutlineChanges={setOutlinesChanges}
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
