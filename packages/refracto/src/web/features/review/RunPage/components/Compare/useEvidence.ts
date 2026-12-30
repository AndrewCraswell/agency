import { useState } from "react"
import type { Issue, Shot } from "../../../../../../review/model.ts"
import type { Block, EvidenceTab } from "../../../../../../review/storyGroups.ts"
import type { Screenshot } from "../../../../../../review/verdicts.ts"
import { levels } from "../../../../../shared/components/IssueLevel/levels.tsx"
import type { Mark } from "../../../../../shared/components/Stage/Stage.types.ts"
import type { TestFailureCardProps } from "./TestFailureCard/TestFailureCard.tsx"

interface Choice {
  changeId: string
  shotId: string
  /** What held up the screenshot when it opened. */
  blockedTab: EvidenceTab | null
  tab: EvidenceTab
  activeIssueId: string | null
}

export type Evidence = ReturnType<typeof useEvidence>

/**
 * Remembers what people look at beside the pictures, and shows the same thing on them. The first new issue is open until
 * someone picks another one.
 */
export function useEvidence(current: Screenshot, block: Block | null, newIssues: readonly Issue[]) {
  const { change, shot } = current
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

  const { tab } = choice
  const activeIssue = newIssues.find(({ id }) => id === choice.activeIssueId) ?? newIssues[0]

  const marks: Mark[] | undefined =
    tab === "accessibility" && newIssues.length > 0
      ? newIssues.map((issue) => ({
          number: issue.number,
          color: levels[issue.level].markColor,
          isActive: issue === activeIssue,
          boxes: issue.boxes[shot.id] ?? []
        }))
      : undefined

  const showsFailure = tab === "tests" && shot.after !== null && shot.hasFailed

  return {
    tab,
    activeIssueId: activeIssue?.id ?? null,
    marks,
    singleLabel: showsFailure ? describeFailedPicture(current) : marks && "Issues",
    /** Why the test failed, to show below the picture of that moment. */
    failedTest: showsFailure ? findFailedTest(shot) : undefined,
    setTab: (next: EvidenceTab) => setChoice({ ...choice, tab: next }),
    setActiveIssueId: (id: string) => setChoice({ ...choice, activeIssueId: id })
  }
}

function findFailedTest({ test }: Shot): Pick<TestFailureCardProps, "details" | "message"> | undefined {
  return test?.message ? { message: test.message, details: test.details } : undefined
}

function describeFailedPicture({ change, shot }: Screenshot): string | undefined {
  if (shot.test?.message) {
    return "When the test failed"
  }

  return change.failure ? "When the story failed" : undefined
}
