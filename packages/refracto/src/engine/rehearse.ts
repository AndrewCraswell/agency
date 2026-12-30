import type { RecordStore } from "../contracts/recordStore.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { joinRun, sliceRun } from "../slicedRun.ts"

/** Works out what a change would make of a run, without saving anything. */
export const rehearse = (
  records: RecordStore,
  run: RunRecord,
  change: (records: RecordStore) => Promise<RunRecord>
): Promise<RunRecord> =>
  change({
    ...records,
    updateRun: async (_id, changeRun) => joinRun(await changeRun(sliceRun(run))),
    async updateBaselines(_scope, changes) {
      // Reading them can refuse the change, and nobody should find that out later.
      for await (const change of changes) {
        void change
      }

      return null
    }
  })
