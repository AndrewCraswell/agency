import path from "node:path"
import type { CiProvider } from "../contracts/ciProvider.ts"
import type { Reporter, RunSummary } from "../contracts/reporter.ts"
import type { SlicedRun } from "../contracts/slicedRun.ts"
import { gatherSummary } from "../engine/gate.ts"
import { gather, headOf } from "../slicedRun.ts"
import { DATA_DIR } from "./dataDir.ts"

interface ReportedRun {
  summary: RunSummary
  files: readonly string[]
}

/** Writes the report files. */
export async function reportRun(
  run: SlicedRun,
  reporters: readonly Reporter[],
  ci: CiProvider | null
): Promise<ReportedRun> {
  const summary = await gather(run, gatherSummary())
  const outputDir = path.join(DATA_DIR, "runs", headOf(run).id)
  const files = await Promise.all(reporters.map((reporter) => reporter.write(run, summary, outputDir)))
  await ci?.reporter.write(run, summary, outputDir)

  return { summary, files }
}
