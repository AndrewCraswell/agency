import { findCiProvider } from "../adapters/ciProviders.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import type { SlicedRun } from "../contracts/slicedRun.ts"
import { baselineImages } from "../engine/baselineImages.ts"
import { publishMeasuredRun } from "../engine/measurePictures.ts"
import { createRunId, type OpenedPart } from "../engine/runParts.ts"
import { joinSavedCaptures } from "../engine/storySelection.ts"
import { headOf } from "../slicedRun.ts"
import { createSpool } from "../spool.ts"
import { writeCaptures } from "./capturesFile.ts"
import { loadConfig, type ResolvedConfig } from "./config.ts"
import { DATA_DIR } from "./dataDir.ts"
import { joinOnDisk } from "./joinedRun.ts"
import { collectImages, deleteParts, openParts } from "./partFiles.ts"
import type { ReportProgress } from "./progress.ts"
import { reportRun } from "./reportRun.ts"
import { addUnstableRun } from "./unstableRuns.ts"

interface MergedRun {
  passed: boolean
}

/** Joins the parts of a run and reports the result. */
export async function merge(report: ReportProgress): Promise<MergedRun> {
  const config = await loadConfig(process.cwd())
  const ci = findCiProvider()

  const origin = { ...(await ci?.readChange(process.env)), id: createRunId(new Date()) }
  // On a person's computer, the parts are someone else's, and theirs shouldn't decide what is captured here.
  using cache = createSpool()
  const parts = await openParts(DATA_DIR, ci ? cache : undefined)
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
  await report({ type: "reported", run: slices, blobs: config.blobs, ...reported })
  await deleteParts(DATA_DIR)

  return { passed: reported.summary.passed }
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
  const run = await joinOnDisk(DATA_DIR, parts, origin)
  const head = headOf(run)

  const images = await baselineImages(config.blobs, origin, () =>
    config.records.loadBaselines({
      project: config.project,
      branch: head.branch,
      commit: head.commit,
      environment: head.environment
    })
  )

  await collectImages(DATA_DIR, images.blobs)

  await publishMeasuredRun(config.records, images, head, () => run.saved.read())
  report({ type: "captured", ms: head.captureMs, environment: head.environment.id, machines: parts.length })

  return run
}
