import type { RecordStore } from "../../contracts/recordStore.ts"
import type { RunRecord } from "../../contracts/runRecord.ts"

/**
 * Lists the newest runs that are about every story. One of a few named stories would look like the whole project in the
 * review app, and replace a run that a person has to review. Someone can make hundreds of those while they work on a
 * change, so this reads on until there are enough others.
 */
export async function listFullRuns(records: Pick<RecordStore, "listRuns">, most: number): Promise<RunRecord[]> {
  let limit = most

  while (true) {
    const runs = await records.listRuns(limit)
    const full = runs.filter(({ onlyStories }) => !onlyStories)

    if (full.length >= most || runs.length < limit) {
      return full.slice(0, most)
    }

    limit *= 2
  }
}
