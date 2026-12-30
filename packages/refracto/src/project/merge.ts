import { findCiProvider } from "../adapters/ciProviders.ts"
import { mapAhead } from "../adapters/pageTree.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import type { SlicedRun } from "../contracts/slicedRun.ts"
import { measurePictures } from "../engine/measurePictures.ts"
import { createRunId, type OpenedPart } from "../engine/runParts.ts"
import { joinSavedCaptures } from "../engine/storySelection.ts"
import { headOf, joinRun } from "../slicedRun.ts"
import { writeCaptures } from "./capturesFile.ts"
import { loadConfig, type ResolvedConfig } from "./config.ts"
import { DATA_DIR } from "./dataDir.ts"
import { joinOnDisk } from "./joinedRun.ts"
import { collectImages, deleteParts, openParts } from "./partFiles.ts"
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
  // On a person's computer, the parts are someone else's, and theirs shouldn't decide what is captured here.
  const parts = await openParts(DATA_DIR, { withCaptures: ci !== null })
  const slices = await saveJoinedRun(config, parts, origin, report)
  const captures = joinSavedCaptures(parts.map((part) => part.captures))

  if (captures) {
    await writeCaptures(DATA_DIR, captures)
  }

  // The cache of the main branch hands this on to later runs.
  if (ci) {
    await addUnstableRun(DATA_DIR, slices)
  }

  const reported = await reportRun(slices, config.reporters, ci)
  // The command line lists what changed, so it still needs all of it.
  const run = await joinRun(slices)
  await deleteParts(DATA_DIR)
  report({ type: "reported", run, ...reported })

  return { config, passed: reported.summary.passed, run }
}

/**
 * Makes one run of the parts, and saves it. The parts can come from someone else's fork. So the CI service says which change
 * this is, and the ID can't be the ID of a run that is already saved. The run reads its results from the disk, so whoever
 * calls this deletes the parts once nobody needs them.
 */
export async function saveJoinedRun(
  config: ResolvedConfig,
  parts: readonly OpenedPart[],
  origin: Pick<RunRecord, "id"> & Partial<Pick<RunRecord, "branch" | "commit" | "pullRequest">>,
  report: ReportProgress
): Promise<SlicedRun> {
  await collectImages(DATA_DIR, config.blobs)
  const run = await joinOnDisk(DATA_DIR, parts, origin)
  const head = headOf(run)

  await config.records.saveRun(
    { ...head, pictureSizes: {}, missingPictures: [] },
    mapAhead(run.saved.read(), async (slice) => ({
      ...slice,
      ...(await measurePictures(slice.results, config.blobs))
    }))
  )
  report({ type: "captured", ms: head.captureMs, environment: head.environment.id, machines: parts.length })

  return run
}
