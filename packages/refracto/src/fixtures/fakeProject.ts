import path from "node:path"
import { isString } from "es-toolkit"
import { afterAll } from "vite-plus/test"
import { localFiles } from "../adapters/localFiles.ts"
import { localFolder } from "../adapters/localFolder.ts"
import { localRunner } from "../adapters/localRunner.ts"
import type { CaptureModes } from "../contracts/captureMode.ts"
import type { CaptureRunner, CaptureSession } from "../contracts/captureRunner.ts"
import type { RunRecord, StoryOutcome } from "../contracts/runRecord.ts"
import { applyDecisions } from "../engine/decisions.ts"
import { runStorybook, type RunOptions } from "../engine/run.ts"
import type { SavedCaptures } from "../engine/storySelection.ts"
import { joinRun } from "../slicedRun.ts"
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

    return { ...(await session), rendererId: "this computer during a test", close: async () => undefined }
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
    blobs: localFolder(path.join(directory, "images")),
    accessibilityCacheDir: path.join(directory, "cache"),
    /** `build` is a finished Storybook, or the stories to put in one. */
    async run(
      build: string | Record<string, string>,
      {
        onClose,
        ...options
      }: Partial<
        Pick<
          RunOptions,
          | "accessibilityCacheDir"
          | "blobs"
          | "checks"
          | "farm"
          | "modes"
          | "runner"
          | "onlyChangedSince"
          | "onlyStories"
          | "part"
          | "projectDir"
          | "stabilizers"
          | "timeoutMs"
          | "workers"
          | "onResult"
          | "onStart"
        >
      > & {
        onFinish?(run: RunRecord, captures: SavedCaptures | null): Promise<void>
        onClose?(this: void): void
      } = {}
    ) {
      return runStorybook({
        project: "fake",
        branch: "main",
        commit: "abc",
        title: null,
        author: null,
        projectDir: directory,
        buildDir: isString(build) ? build : await createFakeStorybook(build),
        modes: desktop,
        workers: 2,
        timeoutMs: 10_000,
        stabilizers: {},
        accessibility: true,
        accessibilityCacheDir: this.accessibilityCacheDir,
        runner: watchClosing(sharedBrowser, onClose),
        blobs: localFolder(path.join(directory, "images")),
        records,
        ...options,
        async onFinish(slices, captures) {
          const run = await joinRun(slices)
          await options.onFinish?.(
            run,
            captures && {
              ...captures,
              stories: new Map(captures.stories.entries()),
              externalAnswers: new Map(captures.externalAnswers.entries()),
              requestedFiles: new Map(captures.requestedFiles.entries())
            }
          )

          return run
        }
      })
    },
    /** Captures every story, and returns the run together with what it keeps for later ones. */
    async runInFull(
      build: string,
      options: Partial<Pick<RunOptions, "blobs" | "farm">> = {}
    ): Promise<{ run: RunRecord; captures: SavedCaptures }> {
      let kept: SavedCaptures | null = null
      const run = await this.run(build, { ...options, onFinish: async (_run, captures) => void (kept = captures) })

      if (!kept) {
        throw new Error("This run kept nothing for later ones.")
      }

      return { run, captures: kept }
    },
    async acceptEverything(run: RunRecord) {
      const { changes } = applyDecisions(
        run,
        run.results.flatMap(({ key }) => [
          { key, part: "image", decision: "accepted" },
          { key, part: "violations", decision: "accepted", reasons: {} }
        ])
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
