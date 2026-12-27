import { expect, it } from "vite-plus/test"
import type { RunRecord } from "../../contracts/runRecord.ts"
import { createRun } from "../../fixtures/results.ts"
import { listFullRuns } from "./listFullRuns.ts"

/** Lists runs, the newest first, and remembers how many each call asked for. */
function createRecords(runs: readonly RunRecord[]) {
  const limits: number[] = []

  return {
    limits,
    async listRuns(limit: number) {
      limits.push(limit)

      return runs.slice(0, limit)
    }
  }
}

const full = (id: string): RunRecord => ({ ...createRun([]), id })
const named = (id: string): RunRecord => ({ ...full(id), onlyStories: ["button"] })

const list = async (records: ReturnType<typeof createRecords>, most: number) =>
  (await listFullRuns(records, most)).map(({ id }) => id)

it("finds the full runs behind any number of runs of named stories", async () => {
  const many = Array.from({ length: 30 }, (_, index) => named(`named-${index}`))

  expect(await list(createRecords([...many, full("a"), named("last"), full("b"), full("c")]), 2)).toEqual(["a", "b"])
  expect(await list(createRecords([...many, full("a")]), 2)).toEqual(["a"])
  expect(await list(createRecords(many), 2)).toEqual([])
})

it("reads no more than it needs when every run is a full one", async () => {
  const records = createRecords([full("a"), full("b"), full("c")])

  expect(await list(records, 2)).toEqual(["a", "b"])
  expect(records.limits).toEqual([2])
})
