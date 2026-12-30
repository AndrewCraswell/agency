import { expect, it } from "vite-plus/test"
import { pagesIn } from "../adapters/pageTree.ts"
import type { SavedRun } from "../adapters/savedRun.ts"
import { collect } from "../collect.ts"
import type { LinePage } from "../contracts/runLines.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import type { memoryObjects } from "../fixtures/memoryObjects.ts"
import { findVerdict, isChange } from "../review/local/describeChanges.ts"
import { toStandIns } from "../runPage.ts"
import { NO_TALLY } from "../storyTally.ts"
import { chooseShared, chooseSingle, startOrder, take } from "./randomOrders.ts"

const PARTS = [0, 1, 2, 3]
const ORDERS = 40
const STEPS = 10

type Counts = Readonly<Record<"approved" | "held" | "open" | "rejected", number>>

function countVerdicts(slice: RunRecord, sizeOf: (index: number) => number): Counts {
  const counts = { approved: 0, held: 0, open: 0, rejected: 0 }

  slice.results.forEach((result, index) => {
    if (isChange(result)) {
      counts[findVerdict(slice, result) ?? "open"] += sizeOf(index)
    }

    counts.held += result.heldApprovals ? sizeOf(index) : 0
  })

  return counts
}

/** Counts what is decided from the sums that the run's own file has, and from its lines, without reading a result. */
async function readSums(objects: ReturnType<typeof memoryObjects>) {
  const [file] = await objects.list("run-records/", 1)
  const saved: SavedRun = JSON.parse(new TextDecoder().decode((await objects.read(file!.key))!.bytes))
  const pages = pagesIn(objects)

  const byTally = [saved.changes, saved.settled].flatMap((root) => {
    const { kinds, stories } = root?.tally ?? NO_TALLY

    return stories.flatMap(([places, results]) =>
      places.map((place, index) => ({ kind: kinds[place]!, count: results[index]! }))
    )
  })

  const lines = await collect(pages.list(saved.lines))
  const read = await Promise.all(lines.map(({ hash }) => pages.read<LinePage>(hash)))

  const byLine = read.flatMap(({ kinds, lines: stories }) =>
    stories.flatMap(({ shots }) => shots.map(([, kind]) => ({ kind: kinds[kind]!, count: 1 })))
  )

  const count = (found: typeof byTally) =>
    countVerdicts(
      toStandIns(
        saved,
        found.map(({ kind }) => kind)
      ),
      (index) => found[index]!.count
    )

  return [count(byTally), count(byLine)]
}

/** Decides in one random order, on pages and on the whole run. Returns the first difference, or null when there is none. */
async function play(seed: number): Promise<string | null> {
  const { asked, chance, objects, paged, run, whole } = await startOrder(seed)
  const story: string[] = []

  for (let at = 0; at < STEPS; at += 1) {
    const latest = await whole.load()
    const step = asked ? chooseShared(chance, latest, { asked, at }) : chooseSingle(chance, latest, at)
    const [refusal, expectedRefusal] = [await take(step, paged), await take(step, whole)]
    const [found, expected] = [await paged.load(), await whole.load()]

    const [entries, expectedEntries] = await Promise.all(
      [paged, whole].map(async ({ records }) => (await records.loadBaselines(run))?.entries)
    )

    const counts = countVerdicts(expected, () => 1)
    const sums = await readSums(objects)
    story.push(`step ${at}: ${expectedRefusal ?? "saved"}`)

    try {
      expect(refusal).toBe(expectedRefusal)
      expect(found).toEqual(expected)
      expect(entries).toEqual(expectedEntries)
      expect(sums).toEqual([counts, counts])
    } catch (error) {
      return [`order ${seed}`, ...story, error instanceof Error ? error.message : ""].join("\n")
    }
  }

  return null
}

it.each(PARTS)(
  "decides on the pages of a run like on the whole of it, whatever the order is (part %i)",
  async (part) => {
    for (let seed = part; seed < ORDERS; seed += PARTS.length) {
      expect(await play(seed)).toBeNull()
    }
  },
  60_000
)
