import type { RunRecord } from "../../contracts/runRecord.ts"
import { viewAs } from "../../engine/ownDecisions.ts"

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

  return { ...run, results: run.results.map((result) => viewAs(result, mine?.decisions[result.key])) }
}
