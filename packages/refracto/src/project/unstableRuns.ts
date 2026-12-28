import { readFile } from "node:fs/promises"
import path from "node:path"
import { z } from "zod"
import { writeFileSafely } from "../adapters/files.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { listUnstable, RECENT_RUNS, type UnstableRun } from "../engine/applyChecks.ts"

const runsSchema = z.array(z.object({ id: z.string(), keys: z.array(z.string()) }))

/** CI keeps this folder of the main branch for later runs, but not their records. So the history is a file of its own. */
const fileIn = (dataDir: string) => path.join(dataDir, "cache", "unstable.json")

/** Lists the runs before this one with their unstable stories, the newest first. */
export async function readUnstableRuns(dataDir: string): Promise<readonly UnstableRun[]> {
  const content = await readFile(fileIn(dataDir), "utf8").catch(() => "[]")

  try {
    return runsSchema.parse(JSON.parse(content))
  } catch {
    // It only counts, so a damaged file means that counting starts again.
    return []
  }
}

/** Adds a run of the whole project. Runs without unstable stories count, too, because they push out older ones. */
export async function addUnstableRun(dataDir: string, { id, results, onlyStories }: RunRecord): Promise<void> {
  if (onlyStories) {
    return
  }

  const earlier = await readUnstableRuns(dataDir)
  const runs = [{ id, keys: listUnstable(results) }, ...earlier.filter((run) => run.id !== id)]
  await writeFileSafely(fileIn(dataDir), `${JSON.stringify(runs.slice(0, RECENT_RUNS))}\n`)
}
