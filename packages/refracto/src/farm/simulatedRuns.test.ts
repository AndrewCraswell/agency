import { expect, it } from "vite-plus/test"
import { startFakeClock } from "../fixtures/fakeClock.ts"
import { simulateRuns, type ProjectKind } from "../fixtures/simulatedFarm.ts"

const TARGET_MS = 30_000

/**
 * Projects that have little in common, so that a rule which only suits one of them fails here. `firstMs` and `laterMs` are
 * how long the first run and the later ones may take, and `machines` is how many the later ones may get.
 */
it.each<[string, ProjectKind, { firstMs?: number; laterMs?: number; machines: number }]>([
  ["light stories", { stories: 500, storyMs: 900, startMs: 1000, load: 0.2 }, { machines: 10 }],
  [
    "all of the code in a single file that is new in each build",
    { stories: 500, storyMs: 750, startMs: 15_000, load: 0.5, machineSpread: 0.36, sendMs: 7000 },
    { firstMs: 60_000, laterMs: 50_000, machines: 30 }
  ],
  [
    "a cloud whose machines slow each other down when more than 10 are busy",
    { stories: 500, storyMs: 900, startMs: 1000, load: 0.2, busyMachines: 10 },
    { firstMs: 45_000, machines: 15 }
  ],
  [
    "a few very slow tests",
    { stories: 300, storyMs: 800, long: { count: 15, ms: 12_000 }, startMs: 1000, load: 0.2 },
    { firstMs: 60_000, machines: 15 }
  ],
  [
    "pages that a machine only has memory for one of",
    { stories: 500, storyMs: 900, startMs: 1000, load: 0.2, memory: 2 },
    { firstMs: 40_000, machines: 35 }
  ],
  [
    "a cloud that needs 25 seconds to start a machine",
    { stories: 500, storyMs: 900, startMs: 1000, load: 0.2, bootMs: 25_000 },
    // Cold starts now fall entirely inside the measured run, even after the farm learns the workload.
    { firstMs: TARGET_MS + 25_000, laterMs: TARGET_MS + 25_000, machines: 15 }
  ]
])("has enough machines and not too many for %s", async (_name, kind, limits) => {
  const [first, ...later] = await simulateRuns(startFakeClock(), kind, { runs: 4, seed: 1 })

  expect([first, ...later].map((run) => run?.captured)).toEqual(Array.from({ length: 4 }, () => kind.stories))
  expect(first?.ms).toBeLessThan(limits.firstMs ?? TARGET_MS)
  expect(Math.max(...later.map(({ ms }) => ms))).toBeLessThan(limits.laterMs ?? TARGET_MS)
  expect(later.at(-1)?.machines).toBeLessThanOrEqual(limits.machines)
})
