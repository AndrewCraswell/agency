import { useState } from "react"
import type { Change } from "../../../../../../review/model.ts"
import type { Screenshot } from "../../../../../../review/verdicts.ts"
import { levels } from "../../../../../shared/components/IssueLevel/levels.tsx"
import type { Mark } from "../../../../../shared/components/Stage/Stage.types.ts"
import type { Block, EvidenceTab } from "../../../../../shared/state/review.ts"

interface Choice {
  changeId: string
  shotId: string
  /** What held up the screenshot when it opened. */
  blockedTab: EvidenceTab | null
  tab: EvidenceTab
  activeIssueId: string | null
}

export type Evidence = ReturnType<typeof useEvidence>

/** Remembers what people look at beside the pictures, and shows the same thing on them. */
export function useEvidence({ change, shot }: Screenshot, block: Block | null) {
  const blockedTab = block && block.tab !== "comments" ? block.tab : null
  const firstTab: EvidenceTab = change.needsDecision ? "visual" : "tests"

  const start: Choice = {
    changeId: change.id,
    shotId: shot.id,
    blockedTab,
    tab: blockedTab ?? firstTab,
    activeIssueId: null
  }

  const [choice, setChoice] = useState(start)

  if (choice.changeId !== change.id) {
    // Every story starts at what blocks it, and one that already fails on main at its error.
    setChoice(start)
  } else if (choice.shotId !== shot.id) {
    // Another mode of the same story keeps what people look at, unless something else blocks that one.
    const isBlockedAnew = blockedTab !== null && blockedTab !== choice.blockedTab
    setChoice({ ...choice, shotId: shot.id, blockedTab, tab: isBlockedAnew ? blockedTab : choice.tab })
  }

  const { tab, activeIssueId } = choice
  const issues = change.issues.filter(({ states }) => states[shot.id])

  const marks: Mark[] | undefined =
    tab === "accessibility" && issues.length > 0
      ? issues
          .filter(({ states }) => states[shot.id] !== "known")
          .map(({ id, number, level, boxes }) => ({
            number,
            color: levels[level].markColor,
            isActive: id === activeIssueId,
            boxes: boxes[shot.id] ?? []
          }))
      : undefined

  const failureLabel = tab === "tests" && shot.after && shot.hasFailed ? describeFailedPicture(change) : undefined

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

  return test?.hasFailed ? "When the test failed" : undefined
}
