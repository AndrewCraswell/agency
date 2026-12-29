import type { RecordStore } from "../contracts/recordStore.ts"
import type { RunRecord } from "../contracts/runRecord.ts"

/** Works out what a change would make of a run, without saving anything. */
export const rehearse = (
  records: RecordStore,
  run: RunRecord,
  change: (records: RecordStore) => Promise<RunRecord>
): Promise<RunRecord> =>
  change({ ...records, updateRun: (_, changeRun) => changeRun(run), updateBaselines: () => Promise.resolve(null) })
