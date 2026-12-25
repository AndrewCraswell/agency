import { expect, it } from "vite-plus/test"
import { sampleRun } from "../../../../testing/samples.ts"
import { sortWaitingRuns } from "./WaitingForYou.utils.ts"

const run = sampleRun("1042")

const runs = [
  { ...run, id: "large", startedAt: "2026-03-12T10:00:00.000Z", counts: { ...run.counts, changed: 90 } },
  { ...run, id: "small", startedAt: "2026-03-11T10:00:00.000Z", counts: { ...run.counts, changed: 2 } },
  { ...run, id: "old", startedAt: "2026-03-10T10:00:00.000Z", counts: { ...run.counts, changed: 30 } }
]

it.each([
  ["quickest", ["small", "old", "large"]],
  ["newest", ["large", "small", "old"]],
  ["oldest", ["old", "small", "large"]]
] as const)("puts the %s review first", (order, expected) => {
  expect(sortWaitingRuns(runs, order).map(({ id }) => id)).toEqual(expected)
})
