import { gitBaselines } from "../adapters/gitBaselines.ts"
import type { RecordStore } from "../contracts/recordStore.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { memoryBranchFiles } from "./memoryBranchFiles.ts"
import { memoryRecords } from "./memoryRecords.ts"
import { createResult, createRun } from "./results.ts"

const folder = ".refracto/baselines"

/** A run on a branch of a repository where the pictures of these stories changed. */
export async function changedCards(storyIds: readonly string[] = ["card", "icon"]) {
  const { commits, files } = memoryBranchFiles()
  const records: RecordStore = { ...memoryRecords(), ...gitBaselines(files, { folder }) }

  const run: RunRecord = {
    ...createRun(
      storyIds.map((storyId) =>
        createResult({
          key: `${storyId}/default`,
          storyId,
          baseline: { image: "old", violations: {} },
          outcome: {
            status: "captured",
            visual: {
              status: "changed",
              image: "new",
              baseline: "old",
              comparison: { status: "unavailable" },
              unstable: false
            },
            accessibility: { status: "off" },
            content: null
          }
        })
      )
    ),
    branch: "cards"
  }

  await records.saveRun(run)
  await records.updateBaselines(
    run,
    run.results.map(({ key, baseline }) => ({ key, from: null, to: baseline }))
  )

  const readImages = async () => {
    const { entries = {} } = (await records.loadBaselines(run)) ?? {}

    return Object.fromEntries(Object.entries(entries).map(([key, { image }]) => [key.split("/")[0], image]))
  }

  return { commits, files, records, run, readImages }
}
