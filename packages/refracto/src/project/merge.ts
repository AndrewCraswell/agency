import { findCiProvider } from "../adapters/ciProviders.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { measurePictures } from "../engine/measurePictures.ts"
import { createRunId, joinParts, type FinishedPart } from "../engine/runParts.ts"
import { joinSavedCaptures } from "../engine/storySelection.ts"
import { writeCaptures } from "./capturesFile.ts"
import { loadConfig, type ResolvedConfig } from "./config.ts"
import { DATA_DIR } from "./dataDir.ts"
import { collectParts, deleteParts } from "./partFiles.ts"
import type { ReportProgress } from "./progress.ts"
import { reportRun } from "./reportRun.ts"
import { addUnstableRun } from "./unstableRuns.ts"

interface MergedRun {
  config: ResolvedConfig
  passed: boolean
  run: RunRecord
}

/** Joins the parts of a run and reports the result. */
export async function merge(report: ReportProgress): Promise<MergedRun> {
  const config = await loadConfig(process.cwd())
  const ci = findCiProvider()

  const origin = { ...(await ci?.readChange(process.env)), id: createRunId(new Date()) }
  const { run, parts } = await saveJoinedRun(config, origin, report)

  const captures = joinSavedCaptures(parts.map((part) => part.captures))

  // On a person's computer, the parts are someone else's, and theirs shouldn't decide what is captured here.
  if (ci && captures) {
    await writeCaptures(DATA_DIR, captures)
  }

  // The cache of the main branch hands this on to later runs.
  if (ci) {
    await addUnstableRun(DATA_DIR, run)
  }

  return { config, passed: await reportRun(run, config.reporters, ci, report), run }
}

/**
 * Makes one run of the parts, and saves it. The parts can come from someone else's fork. So the CI service says which change
 * this is, and the ID can't be the ID of a run that is already saved.
 */
export async function saveJoinedRun(
  config: ResolvedConfig,
  origin: Pick<RunRecord, "id"> & Partial<Pick<RunRecord, "branch" | "commit" | "pullRequest">>,
  report: ReportProgress
): Promise<{ run: RunRecord; parts: readonly FinishedPart[] }> {
  const parts = await collectParts(DATA_DIR, config.blobs)
  const run = { ...joinParts(parts), ...origin }
  await config.records.saveRun({ ...run, ...(await measurePictures(run.results, config.blobs)) })
  await deleteParts(DATA_DIR)
  report({ type: "captured", ms: run.captureMs, environment: run.environment.id, machines: parts.length })

  return { run, parts }
}
