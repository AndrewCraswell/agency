import path from "node:path"
import { localFiles } from "../adapters/localFiles.ts"
import { localFolder } from "../adapters/localFolder.ts"
import { localRunner } from "../adapters/localRunner.ts"
import type { RunRecord, StoryOutcome } from "../contracts/runRecord.ts"
import type { CaptureModes } from "../engine/capturePlan.ts"
import { applyDecisions } from "../engine/decisions.ts"
import { needsReview } from "../engine/gate.ts"
import { runStorybook } from "../engine/run.ts"
import { createFakeStorybook } from "./fakeStorybook.ts"
import { createTemporaryFolder } from "./temporaryFolder.ts"

const desktop: CaptureModes = { default: { viewport: { width: 400, height: 300 } } }

/** Creates a project that can run several versions of a Storybook against the same baselines. */
export async function createProject() {
  const directory = await createTemporaryFolder()
  const records = localFiles({ baselines: path.join(directory, "baselines"), runs: path.join(directory, "runs") })

  return {
    baselinesDir: path.join(directory, "baselines"),
    imagesDir: path.join(directory, "images"),
    async run(stories: Record<string, string>, options: { modes?: CaptureModes; timeoutMs?: number } = {}) {
      return runStorybook({
        project: "fake",
        branch: "main",
        commit: "abc",
        buildDir: await createFakeStorybook(stories),
        modes: options.modes ?? desktop,
        workers: 2,
        timeoutMs: options.timeoutMs ?? 10_000,
        accessibility: true,
        accessibilityCacheDir: path.join(directory, "cache"),
        runner: localRunner(),
        blobs: localFolder(path.join(directory, "images")),
        records
      })
    },
    async acceptEverything(run: RunRecord) {
      const { changes } = applyDecisions(
        run,
        run.results.flatMap((result) =>
          (["image", "violations"] as const)
            .filter((part) => needsReview(result, part))
            .map((part) => ({ key: result.key, part, decision: "accepted" }))
        )
      )
      const { project, branch, commit, environment } = run
      await records.updateBaselines({ project, branch, commit, environment }, changes)
    }
  }
}

export function outcomeOf(run: RunRecord, key: string): StoryOutcome | undefined {
  return run.results.find((result) => result.key === key)?.outcome
}
