import { measurePictures } from "../engine/measurePictures.ts"
import { createRunId, joinParts } from "../engine/runParts.ts"
import { joinSavedCaptures } from "../engine/storySelection.ts"
import { writeCaptures } from "./capturesFile.ts"
import { findCiProvider } from "./ci.ts"
import { loadConfig } from "./config.ts"
import { DATA_DIR } from "./dataDir.ts"
import { formatSeconds, print } from "./output.ts"
import { collectParts, deleteParts } from "./partFiles.ts"
import { reportRun } from "./reportRun.ts"

/** Joins the parts of a run and reports the result. Returns the exit code. */
export async function merge(): Promise<number> {
  const config = await loadConfig(process.cwd())
  const ci = findCiProvider()
  const parts = await collectParts(DATA_DIR, config.blobs)
  // The parts can come from someone else's fork. So the CI service says which change this is, and the new ID can't be the
  // ID of a run that is already saved.
  const run = { ...joinParts(parts), ...(await ci?.readChange(process.env)), id: createRunId(new Date()) }
  await config.records.saveRun({ ...run, pictureSizes: await measurePictures(run.results, config.blobs) })
  const captures = joinSavedCaptures(parts.map((part) => part.captures))

  // On a person's computer, the parts are someone else's, and theirs shouldn't decide what is captured here.
  if (ci && captures) {
    await writeCaptures(DATA_DIR, captures)
  }

  await deleteParts(DATA_DIR)

  const machines = parts.length === 1 ? "1 machine" : `${parts.length} machines`
  print(`Captured in ${formatSeconds(run.captureMs)} by ${machines} on ${run.environment.id}.`)

  return (await reportRun(run, config.reporters, ci)) ? 0 : 1
}
