import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import { setHeld } from "../../engine/decisions.ts"
import { needsReview, type ReviewPart } from "../../engine/gate.ts"

/**
 * Shows a run that waits for several people the way it is for one of them. Everyone decides for themself, so what others
 * decided stays open until this person has answered, too.
 */
export function showOwnDecisions(run: RunRecord, myId: string): RunRecord {
  const { answers = [], review } = run
  const mine = answers.find(({ personId }) => personId === myId)

  if (review || answers.length === 0 || (mine && mine.verdict !== null)) {
    return run
  }

  const approvedKeys = new Set(mine?.approvedKeys)

  return {
    ...run,
    results: run.results.map((result) => (approvedKeys.has(result.key) ? result : openAgain(result)))
  }
}

function openAgain(result: StoryResult): StoryResult {
  const { decisions, heldApprovals = [] } = result

  const isOpen = (part: ReviewPart) =>
    decisions[part] === "rejected" || (heldApprovals.includes(part) && isLeft(result, part))

  if (!isOpen("image") && !isOpen("violations")) {
    return result
  }

  const opened: StoryResult = {
    ...result,
    decisions: {
      ...decisions,
      image: isOpen("image") ? null : decisions.image,
      violations: isOpen("violations") ? null : decisions.violations
    }
  }

  return setHeld(
    opened,
    heldApprovals.filter((part) => !isOpen(part))
  )
}

/** Someone gave a reason to ignore the issues of a changed picture. That stays, because the picture is what is left to decide. */
const isLeft = (result: StoryResult, part: ReviewPart) => part === "image" || !needsReview(result, "image")
