import type { RecordStore } from "../contracts/recordStore.ts"
import { DecisionRefusedError } from "../decisionRefused.ts"

/** Refuses to approve everything in a run that is no longer what someone looked at. */
export class ChangedRunError extends DecisionRefusedError {
  constructor() {
    super("This run has changed since you opened it. Reload the page and check it before you approve it.")
    this.name = "ChangedRunError"
  }
}

/** Only changes a run while its lines are still those of this version. Someone else can decide at the same time. */
export const expectVersion = (records: RecordStore, version: string): RecordStore => ({
  ...records,
  updateRun: (id, change) =>
    records.updateRun(id, async (current) => {
      const sums = await current.saved.lines.readSums()

      if (sums.version !== version) {
        throw new ChangedRunError()
      }

      return change(current)
    })
})
