import { useState } from "react"
import type { Change, Shot } from "../../../../../../review/model.ts"
import { levels } from "../../../../../shared/components/IssueLevel/levels.tsx"
import type { Mark } from "../../../../../shared/components/Stage/Stage.types.ts"
import type { Block, EvidenceTab } from "../../../../../shared/state/review.ts"

/** Remembers what people look at beside the pictures, and shows the same thing on them. */
export function useEvidence(change: Change, shot: Shot | null, block: Block | null) {
  const firstTab: EvidenceTab = change.needsDecision ? "visual" : "tests"
  const start = {
    changeId: change.id,
    tab: block && block.tab !== "comments" ? block.tab : firstTab,
    activeIssueId: null
  }
  const [choice, setChoice] = useState<{ changeId: string; tab: EvidenceTab; activeIssueId: string | null }>(start)

  // Every change starts at what blocks it, and a story that already fails on main at its error.
  if (choice.changeId !== change.id) {
    setChoice(start)
  }

  const { tab, activeIssueId } = choice
  const marks: Mark[] | undefined =
    tab === "accessibility" && change.issues.length > 0 && shot
      ? change.issues
          .filter(({ isNew }) => isNew)
          .map(({ id, number, level, boxes }) => ({
            number,
            color: levels[level].markColor,
            isActive: id === activeIssueId,
            boxes: boxes[shot.id] ?? []
          }))
      : undefined
  const failureLabel = tab === "tests" && shot?.after && shot.hasFailed ? describeFailedPicture(change) : undefined

  return {
    tab,
    activeIssueId,
    marks,
    singleLabel: marks ? "Issues" : failureLabel,
    setTab: (next: EvidenceTab) => setChoice({ ...choice, tab: next }),
    setActiveIssueId: (id: string) => setChoice({ ...choice, activeIssueId: id })
  }
}

function describeFailedPicture({ failure, test }: Change): string | undefined {
  if (failure) {
    return "When the story failed"
  }

  return test?.failedCount ? "When the test failed" : undefined
}
