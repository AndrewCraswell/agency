import { once } from "es-toolkit"
import type { LineRange, RunLines } from "./contracts/runLines.ts"
import type { RunRecord } from "./contracts/runRecord.ts"
import { hashBytes } from "./hash.ts"
import { startLinePage, tallyLines } from "./linePage.ts"
import { gatherRunFacts } from "./review/local/gatherRunFacts.ts"
import { describeLine } from "./review/local/storyLine.ts"
import { groupKinds, toPage, toStandIns } from "./runPage.ts"
import { isSettled } from "./settledStories.ts"
import { groupStories } from "./slicedRun.ts"

/** Nobody has saved the run in this state, so no review of it is remembered on a page either. */
const REVIEW = 0

/** Works the lines of a run out from its results, for one that isn't saved in pages. That only happens once they are needed. */
export function linesInMemory(head: RunRecord, read: () => AsyncIterable<RunRecord>): RunLines {
  const find = once(async () => {
    const lines = startLinePage()
    const facts = gatherRunFacts(head)

    for await (const slice of read()) {
      const kinds = groupKinds(toPage(slice, REVIEW))

      for (const story of groupStories(slice)) {
        const line = isSettled(story) ? null : await describeLine(slice, story)
        facts.add(story, line)

        if (line) {
          const own = kinds.get(line.id) ?? []
          lines.add(
            line,
            story.map(({ mode }, index) => [mode, own[index]!])
          )
        }
      }
    }

    const page = lines.finish()

    return { page, tally: tallyLines(page), version: hashBytes(JSON.stringify(page)), ...facts.finish() }
  })

  return {
    async readSums() {
      const { environmentChange, firstComponents, notCaptured, tally, version } = await find()

      return {
        version,
        stories: tally,
        environmentChange,
        firstComponentCount: firstComponents?.length ?? null,
        notCaptured: notCaptured && { since: notCaptured.since, count: notCaptured.components.length }
      }
    },
    async *readPages(count, { from, to } = { from: 0, to: Infinity }) {
      const { page, tally } = await find()

      if (isInside(count(tally), { from, to })) {
        yield { start: 0, page }
      }
    },
    async readChangesSince(version) {
      return version === (await find()).version ? noChanges() : null
    },
    readFirstComponents: async ({ from, to }) => (await find()).firstComponents?.slice(from, to) ?? [],
    readNotCaptured: async ({ from, to }) => (await find()).notCaptured?.components.slice(from, to) ?? [],
    toStandIns: (kinds) => toStandIns({ head, review: REVIEW }, kinds)
  }
}

const isInside = (count: number, { from, to }: LineRange) => count > from && to > 0

async function* noChanges(): AsyncGenerator<never, void> {
  // Nothing has changed.
}
