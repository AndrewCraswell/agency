import path from "node:path"
import type { CiProvider } from "../contracts/ciProvider.ts"
import type { Reporter } from "../contracts/reporter.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { summarizeRun } from "../engine/gate.ts"
import { DATA_DIR } from "./dataDir.ts"
import type { ReportProgress } from "./progress.ts"

/** Writes the report files. Returns whether the run passed. */
export async function reportRun(
  run: RunRecord,
  reporters: readonly Reporter[],
  ci: CiProvider | null,
  report: ReportProgress
): Promise<boolean> {
  const summary = summarizeRun(run)
  const outputDir = path.join(DATA_DIR, "runs", run.id)
  const files = await Promise.all(reporters.map((reporter) => reporter.write(run, summary, outputDir)))
  await ci?.reporter.write(run, summary, outputDir)
  report({ type: "reported", run, summary, files })

  return summary.passed
}
