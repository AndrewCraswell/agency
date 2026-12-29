import type { RunRecord } from "../../contracts/runRecord.ts"
import { isDecided, viewAs } from "../../engine/ownDecisions.ts"

/**
 * The run as one person has decided about it, for everything that compares with their own answer. What is in the baselines
 * counts for everyone.
 */
export function viewRunAs(run: RunRecord, myId: string): RunRecord {
  const mine = run.answers?.find(({ personId }) => personId === myId)

  return run.answers?.length
    ? { ...run, results: run.results.map((result) => viewAs(result, mine?.decisions[result.key])) }
    : run
}

/**
 * Shows a run that waits for several people the way it is for one of them. Everyone decides for themself, so what others
 * decided stays open until this person has answered, too.
 */
export function showOwnDecisions(run: RunRecord, myId: string): RunRecord {
  const { answers = [], review } = run
  const mine = answers.find(({ personId }) => personId === myId)

  // A review can be there while pictures are still open, and then everyone else still has to decide.
  const isOver = review !== null && isDecided(run)

  return isOver || (mine && mine.verdict !== null) ? run : viewRunAs(run, myId)
}
