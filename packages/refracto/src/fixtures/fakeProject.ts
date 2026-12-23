import path from "node:path"
import { afterAll } from "vitest"
import { localFiles } from "../adapters/localFiles.ts"
import { localFolder } from "../adapters/localFolder.ts"
import { localRunner } from "../adapters/localRunner.ts"
import type { CaptureModes } from "../contracts/captureMode.ts"
import type { CaptureRunner, CaptureSession } from "../contracts/captureRunner.ts"
import type { RunRecord, StoryOutcome } from "../contracts/runRecord.ts"
import { applyDecisions } from "../engine/decisions.ts"
import { needsReview } from "../engine/gate.ts"
import { runStorybook, type RunOptions } from "../engine/run.ts"
import { createFakeStorybook } from "./fakeStorybook.ts"
import { createTemporaryFolder } from "./temporaryFolder.ts"

const desktop: CaptureModes = { default: { viewport: { width: 400, height: 300 } } }

const localBrowser = localRunner({ workersPerBrowser: Infinity })
let session: Promise<CaptureSession> | undefined

/**
 * Runs every capture of a test file in one browser. A test can need three runs, and on a busy computer Chromium can take
 * several seconds to close after each one.
 */
const sharedBrowser: CaptureRunner = {
  ...localBrowser,
  async open(options) {
    session ??= localBrowser.open(options)

    return { ...(await session), close: async () => undefined }
  }
}

afterAll(async () => (await session)?.close(), 60_000)

/** Creates a project that can run several versions of a Storybook against the same baselines. */
export async function createProject() {
  const directory = await createTemporaryFolder()
  const records = localFiles({ baselines: path.join(directory, "baselines"), runs: path.join(directory, "runs") })

  return {
    records,
    imagesDir: path.join(directory, "images"),
    async run(
      stories: Record<string, string>,
      {
        onClose,
        ...options
      }: Partial<Pick<RunOptions, "modes" | "part" | "timeoutMs" | "onFinish" | "onStart">> & { onClose?(): void } = {}
    ) {
      return runStorybook({
        project: "fake",
        branch: "main",
        commit: "abc",
        title: null,
        author: null,
        buildDir: await createFakeStorybook(stories),
        modes: desktop,
        workers: 2,
        timeoutMs: 10_000,
        accessibility: true,
        accessibilityCacheDir: path.join(directory, "cache"),
        runner: watchClosing(sharedBrowser, onClose),
        blobs: localFolder(path.join(directory, "images")),
        records,
        ...options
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

/** Calls `onClose` when a run starts to close its browsers. */
function watchClosing(runner: CaptureRunner, onClose?: () => void): CaptureRunner {
  return {
    ...runner,
    async open(options) {
      const session = await runner.open(options)

      return {
        ...session,
        close() {
          onClose?.()

          return session.close()
        }
      }
    }
  }
}

export function outcomeOf(run: RunRecord, key: string): StoryOutcome | undefined {
  return run.results.find((result) => result.key === key)?.outcome
}
