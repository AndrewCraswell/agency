import type { RecordStore } from "../contracts/recordStore.ts"
import type { SlicedRun } from "../contracts/slicedRun.ts"

/** Works out what a change would make of a run, without saving anything. */
export const rehearse = (
  records: RecordStore,
  run: SlicedRun,
  change: (records: RecordStore) => Promise<SlicedRun>
): Promise<SlicedRun> =>
  change({
    ...records,
    updateRun: (_id, changeRun) => changeRun(run),
    async updateBaselines(_scope, changes) {
      // Reading them can refuse the change, and nobody should find that out later.
      for await (const change of changes) {
        void change
      }

      return null
    }
  })
