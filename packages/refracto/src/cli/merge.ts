import { findCiProvider } from "../adapters/ciProviders.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { measurePictures } from "../engine/measurePictures.ts"
import { createRunId, joinParts, type FinishedPart } from "../engine/runParts.ts"
import { joinSavedCaptures } from "../engine/storySelection.ts"
import { writeCaptures } from "./capturesFile.ts"
import { loadConfig, type ResolvedConfig } from "./config.ts"
import { DATA_DIR } from "./dataDir.ts"
import { formatSeconds, print } from "./output.ts"
import { collectParts, deleteParts } from "./partFiles.ts"
import { reportRun } from "./reportRun.ts"
import { printRunForScripts } from "./status.ts"

/** Joins the parts of a run and reports the result. Returns the exit code. */
export async function merge({ json = false }: { json?: boolean }): Promise<number> {
  const config = await loadConfig(process.cwd())
  const ci = findCiProvider()

  const { run, parts } = await saveJoinedRun(config, {
    ...(await ci?.readChange(process.env)),
    id: createRunId(new Date())
  })

  const captures = joinSavedCaptures(parts.map((part) => part.captures))

  // On a person's computer, the parts are someone else's, and theirs shouldn't decide what is captured here.
  if (ci && captures) {
    await writeCaptures(DATA_DIR, captures)
  }

  const passed = await reportRun(run, config.reporters, ci)

  if (json) {
    await printRunForScripts(run, config)
  }

  return passed ? 0 : 1
}

/**
 * Makes one run of the parts, and saves it. The parts can come from someone else's fork. So the CI service says which change
 * this is, and the ID can't be the ID of a run that is already saved.
 */
export async function saveJoinedRun(
  config: ResolvedConfig,
  origin: Pick<RunRecord, "id"> & Partial<Pick<RunRecord, "branch" | "commit">>
): Promise<{ run: RunRecord; parts: readonly FinishedPart[] }> {
  const parts = await collectParts(DATA_DIR, config.blobs)
  const run = { ...joinParts(parts), ...origin }
  await config.records.saveRun({ ...run, ...(await measurePictures(run.results, config.blobs)) })
  await deleteParts(DATA_DIR)

  const machines = parts.length === 1 ? "1 machine" : `${parts.length} machines`
  print(`Captured in ${formatSeconds(run.captureMs)} by ${machines} on ${run.environment.id}.`)

  return { run, parts }
}
