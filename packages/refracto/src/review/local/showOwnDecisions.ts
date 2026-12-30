import type { RunRecord } from "../../contracts/runRecord.ts"
import type { SlicedRun } from "../../contracts/slicedRun.ts"
import { isDecided, viewAs } from "../../engine/ownDecisions.ts"
import { changeSlices, everySlice, headOf } from "../../slicedRun.ts"

/**
 * The run as one person has decided about it, for everything that compares with their own answer. What is in the baselines
 * counts for everyone. Null is someone who hasn't decided anything. It does the same for a slice.
 */
export function viewRunAs(run: RunRecord, myId: string | null): RunRecord {
  const mine = run.answers?.find(({ personId }) => personId === myId)

  return run.answers?.length
    ? { ...run, results: run.results.map((result) => viewAs(result, mine?.decisions[result.key])) }
    : run
}

/**
 * Shows a run that waits for several people the way it is for one of them. Everyone decides for themself, so what others
 * decided stays open until this person has answered, too.
 */
export async function showOwnDecisions(run: SlicedRun, myId: string): Promise<SlicedRun> {
  const { answers = [] } = headOf(run)
  const mine = answers.find(({ personId }) => personId === myId)
  const isAnswered = answers.length === 0 || (mine && mine.verdict !== null)

  return isAnswered || (await isOver(run)) ? run : changeSlices(run, (slice) => viewRunAs(slice, myId))
}

/** A review can be there while pictures are still open, and then everyone else still has to decide. */
const isOver = async (run: SlicedRun) => headOf(run).review !== null && everySlice(run, isDecided)
