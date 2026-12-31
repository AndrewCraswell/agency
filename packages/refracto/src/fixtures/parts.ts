import { collect } from "../collect.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { joinParts, type FinishedPart, type OpenedPart } from "../engine/runParts.ts"

/** Opens a part that was never on disk. */
export function openInMemory({ captures, part, plannedKeys, run }: FinishedPart): OpenedPart {
  return {
    part,
    plan: { count: plannedKeys.length, hash: plannedKeys.join() },
    run: { ...run, results: [] },
    captures: captures && {
      ...captures,
      stories: new Map(captures.stories),
      externalAnswers: new Map(captures.externalAnswers),
      requestedFiles: new Map(captures.requestedFiles)
    },
    characters: JSON.stringify(run).length,
    async *readResults() {
      // One at a time, so that nothing can count on getting them together.
      for (const result of run.results) {
        yield [result]
      }
    }
  }
}

/** Joins parts of a run that fits into memory. */
export async function joinInMemory(parts: readonly FinishedPart[]): Promise<RunRecord> {
  const { head, readResults } = joinParts(parts.map(openInMemory))

  return { ...head, results: (await collect(readResults())).flat() }
}
