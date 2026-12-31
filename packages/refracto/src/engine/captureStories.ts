import type { BlobStore } from "../contracts/blobStore.ts"
import { browserForMode } from "../contracts/browserModes.ts"
import type { CaptureModes } from "../contracts/captureMode.ts"
import type { BrowserName } from "../contracts/captureRunner.ts"
import type { StoryIdentity, StoryResult } from "../contracts/runRecord.ts"
import { AXE_PATH, type CheckCache } from "./accessibility.ts"
import type { BrowserSessions } from "./browserSession.ts"
import { startCaptureWorker, type CaptureWorker } from "./captureWorker.ts"
import { createComparisonPool } from "./comparisonPool.ts"
import type { PreparedStabilizers } from "./pageStabilizers.ts"
import { runQueue } from "./queue.ts"
import type { ReadFile, SiteServer } from "./siteServer.ts"
import { createStepClock, type StepTimes } from "./stepTimes.ts"
import type { StoryBaseline } from "./storyBaseline.ts"
import { createTraceLog, type StoryTrace } from "./storyTrace.ts"

/** A story to capture, and what to compare it with. */
export interface PlannedStory {
  identity: StoryIdentity
  /** Null for a story that only warms up the page. Nobody needs its picture. */
  known: StoryBaseline | null
}

export interface CapturedStory {
  result: StoryResult
  /** What it loaded. Something from another host can still arrive while the next stories are captured. */
  readTrace(this: void): StoryTrace
  /** Files of the Storybook that were asked for since the last story, by whichever story. */
  requestedFiles: readonly string[]
  stepTimes: StepTimes
}

export interface CaptureStoriesOptions {
  sessions: BrowserSessions
  /** Serves the Storybook, and axe if there are accessibility checks. */
  site: SiteServer
  /** Reads a file of the finished Storybook. */
  readSiteFile: ReadFile
  /** Reads the file that defines a story, to find the line of a test that failed. */
  readSource: ReadFile
  modes: CaptureModes
  stabilizers: PreparedStabilizers
  timeoutMs: number
  /** Null when accessibility checks are off for the whole run. */
  accessibility: { axe: { version: string }; cache: CheckCache | null } | null
  blobs: BlobStore
  workers: number
  /** Returns the next story for a worker, or null when there are none left for it. The first worker is 0. */
  next(this: void, worker: number): Promise<PlannedStory | null>
  onTrace?(this: void, key: string, trace: StoryTrace): void
  onCaptured(this: void, story: CapturedStory): void
}

/**
 * Captures stories in the browsers of this machine, and compares each with its baseline. It knows nothing about the run they
 * belong to, so it works the same for a whole run and for the stories that one machine of a farm gets.
 */
export async function captureStories(options: CaptureStoriesOptions): Promise<void> {
  const { accessibility, sessions, next, onCaptured, onTrace, site, workers, ...shared } = options
  const comparisons = createComparisonPool()
  const trace = createTraceLog(onTrace)

  try {
    await runQueue({
      next,
      workers,
      async startWorker() {
        const clock = createStepClock()

        const pages = new Map<BrowserName, CaptureWorker>()

        const open = (browser: BrowserName) =>
          startCaptureWorker({
            session: sessions.forBrowser(browser),
            ...shared,
            clock,
            siteUrl: site.url,
            trace,
            comparisons,
            accessibility: accessibility && {
              axe: { version: accessibility.axe.version, url: site.url + AXE_PATH },
              cache: accessibility.cache
            }
          })

        return {
          async stop() {
            await Promise.all([...pages.values()].map((page) => page.stop()))
          },
          async run(story) {
            const browser = browserForMode(story.identity.mode)
            let worker = pages.get(browser)

            if (!worker) {
              worker = await open(browser)
              pages.set(browser, worker)
            }

            const result = await worker.capture(story)
            const stepTimes = clock.take()

            if (result) {
              const { key } = result
              onCaptured({
                result,
                readTrace: () => trace.read(key),
                requestedFiles: site.takeRequestedFiles(),
                stepTimes
              })
            }
          }
        }
      }
    })
    trace.flush()
  } finally {
    await comparisons.close()
  }
}
