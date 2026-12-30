import { createReadStream } from "node:fs"
import path from "node:path"
import { sumBy } from "es-toolkit"
import { writeFileSafely } from "../adapters/files.ts"
import type { RunRecord, StoryResult } from "../contracts/runRecord.ts"
import type { SlicedRun } from "../contracts/slicedRun.ts"
import { joinParts, type OpenedPart } from "../engine/runParts.ts"
import { countSettled } from "../review/local/findOpenViolations.ts"
import { isSettled } from "../settledStories.ts"
import { groupStories, openSlices, readsAll } from "../slicedRun.ts"
import { partsDirectory } from "./partFiles.ts"

/**
 * Makes one run of the parts, which are checked on the way. It has a file of its own beside them, because a report reads the
 * results several times. So it's only there until `deleteParts`.
 */
export async function joinOnDisk(
  dataDir: string,
  parts: readonly OpenedPart[],
  origin: Partial<RunRecord>
): Promise<SlicedRun> {
  const { head: joined, readResults } = joinParts(parts)
  const head = { ...joined, ...origin }
  const file = path.join(partsDirectory(dataDir), "joined.jsonl")
  let settledIssues = 0

  async function* writeLines() {
    for await (const results of readResults()) {
      settledIssues += sumBy(groupStories({ results }).filter(isSettled), countSettled)
      yield `${JSON.stringify(results)}\n`
    }
  }

  await writeFileSafely(file, writeLines())

  async function* read(): AsyncGenerator<RunRecord, void> {
    for await (const line of readLines(file)) {
      const results: StoryResult[] = JSON.parse(line)
      yield { ...head, results }
    }
  }

  return openSlices({ head, ...readsAll(read, head), countSettledIssues: () => settledIssues })
}

/** Node's own way to do this reads a thousand lines ahead, and a line here has hundreds of results. */
async function* readLines(file: string): AsyncGenerator<string, void> {
  let rest = ""

  for await (const chunk of createReadStream(file, "utf8")) {
    const lines = `${rest}${chunk}`.split("\n")
    rest = lines.pop() ?? ""
    yield* lines
  }
}
