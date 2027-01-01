import type { BlobStore } from "../contracts/blobStore.ts"
import type { CaptureMode, CaptureModes, Viewport } from "../contracts/captureMode.ts"
import type { CaptureSession } from "../contracts/captureRunner.ts"
import type {
  AccessibilityResult,
  StoryIdentity,
  StoryOutcome,
  StoryResult,
  VisualResult
} from "../contracts/runRecord.ts"
import type { TestRecord } from "../contracts/testRecord.ts"
import { readPngSize } from "../pngSize.ts"
import { checkAccessibility, markNewViolations, type AxeSource, type CheckCache } from "./accessibility.ts"
import { writeBlob } from "./blobs.ts"
import type { PlannedStory } from "./captureStories.ts"
import type { ComparisonPool } from "./comparisonPool.ts"
import { isSameFailure } from "./knownFailures.ts"
import {
  compareLooks,
  createLook,
  findShownIgnored,
  isRepeated,
  isSameLook,
  passesWithoutReview,
  writeLook,
  type Look
} from "./looks.ts"
import { isStuck } from "./pageLimits.ts"
import type { PreparedStabilizers } from "./pageStabilizers.ts"
import { savePreview } from "./previews.ts"
import type { ReadFile } from "./siteServer.ts"
import type { StepClock } from "./stepTimes.ts"
import type { StoredLook } from "./storedLook.ts"
import type { StoryBaseline } from "./storyBaseline.ts"
import { openStoryPage, type Patience, type StoryCapture, type StoryPage } from "./storyPage.ts"
import type { TraceLog } from "./storyTrace.ts"
import { summarizeTest } from "./summarizeTest.ts"

type StoryFailure = Extract<StoryCapture, { status: "failed" }>

export interface CaptureWorkerOptions {
  session: CaptureSession
  siteUrl: string
  /** Read the served Storybook and the project's stories, to find the line of a story that failed. */
  readSiteFile: ReadFile
  readSource: ReadFile
  modes: CaptureModes
  stabilizers: PreparedStabilizers
  timeoutMs: number
  /** Null when accessibility checks are off for the whole run. */
  accessibility: { axe: AxeSource; cache: CheckCache | null } | null
  blobs: BlobStore
  comparisons: ComparisonPool
  /** Notes what each story loads. */
  trace: TraceLog
  /** Notes how long each step takes. */
  clock: StepClock
}

export interface CaptureWorker {
  capture(this: void, story: PlannedStory): Promise<StoryResult>
  stop(this: void): Promise<void>
}

/** Opens one browser page that captures stories one after another and compares each with its baseline. */
export async function startCaptureWorker(options: CaptureWorkerOptions): Promise<CaptureWorker> {
  const { accessibility: checks, blobs, clock, modes, session, siteUrl, stabilizers, timeoutMs, trace } = options
  let currentKey = ""

  const openPage = async () =>
    openStoryPage({
      browser: await session.connect(),
      siteUrl,
      stabilizers,
      timeoutMs,
      clock,
      onSiteFile: (file) => trace.addFile(currentKey, file),
      onExternalRequest: (host) => trace.addExternalRequest(currentKey, host),
      onUnreachableHost: (host) => trace.addUnreachableHost(currentKey, host)
    })

  let storyPage: StoryPage = await openPage()

  async function replacePage() {
    await storyPage.close().catch(() => undefined)
    storyPage = await openPage()
  }

  /** Captures a story. If the browser fails, a fresh page replaces the broken one, and the story gets one more try. */
  async function openAndCapture(
    identity: StoryIdentity,
    mode: CaptureMode,
    patience?: Patience
  ): Promise<StoryCapture> {
    let problem = ""

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        return await storyPage.capture(identity, mode, patience)
      } catch (error) {
        problem = describeError(error)
        await replacePage()
      }
    }

    return {
      status: "failed",
      reason: "browser",
      message: problem,
      image: null,
      content: null,
      test: null,
      lateHosts: [],
      viewport: null
    }
  }

  async function check(
    { accessibility }: Extract<StoryCapture, { status: "captured" }>,
    context: { mode: CaptureMode; imageHash: string; accepted: Readonly<Record<string, number>> }
  ): Promise<AccessibilityResult> {
    if (!checks || context.mode.accessibility === false || !accessibility.enabled) {
      return { status: "off" }
    }

    try {
      const { passes, violations, reused } = await checkAccessibility({
        page: storyPage.page,
        story: currentKey,
        imageHash: context.imageHash,
        timeoutMs,
        ...checks
      })

      return {
        status: "checked",
        reused,
        strict: accessibility.strict,
        violations: markNewViolations(violations, context.accepted),
        passes
      }
    } catch (error) {
      if (await isStuck(storyPage.page)) {
        await replacePage()
      }

      return { status: "failed", message: describeError(error) }
    }
  }

  async function describeTest(
    { storyId, file }: StoryIdentity,
    { status, test }: StoryCapture
  ): Promise<{ test?: TestRecord }> {
    const { readSiteFile, readSource } = options
    const hasFailed = status === "failed"

    return test ? { test: await summarizeTest(test, { storyId, file, readSource, readSiteFile, hasFailed }) } : {}
  }

  /** Only for the capture that counts. A file that is missing from another one makes no difference. */
  function noteLateHosts({ lateHosts }: StoryCapture) {
    for (const host of lateHosts) {
      trace.addUnreachableHost(currentKey, host)
    }
  }

  async function captureOutcome(
    identity: StoryIdentity,
    { baseline, previous, acceptedViolations, knownFailure }: StoryBaseline
  ): Promise<{ outcome: StoryOutcome; viewport: Viewport | null }> {
    const mode = modes[identity.mode]!
    const isKnown = (failure: StoryFailure) => knownFailure !== null && isSameFailure(knownFailure, failure)
    let first = await openAndCapture(identity, mode)
    let unstable = false

    // On a busy computer, a play function can give up too early. `openAndCapture` has already tried again if the browser failed.
    if (first.status === "failed" && first.reason !== "browser" && !isKnown(first)) {
      const second = await openAndCapture(identity, mode, { settle: true, takeTime: true })

      if (second.status === "captured") {
        unstable = true
        first = second
      }
    }

    if (first.status === "failed") {
      noteLateHosts(first)
      const { status, reason, message, image, content, viewport } = first

      const outcome: StoryOutcome = {
        status,
        reason,
        message,
        image: image && (await writeBlob(blobs, image)),
        pictureSize: readPngSize(image) ?? undefined,
        content,
        isKnown: isKnown(first),
        ...(!baseline && (previous || knownFailure) && { hasEarlierBaseline: true }),
        ...(await describeTest(identity, first))
      }

      return { outcome, viewport }
    }

    /** Describes a capture. Its story has to be open still, because axe reads the page. */
    const examine = async (taken: Extract<StoryCapture, { status: "captured" }>, look: Look) => {
      const context = { mode, imageHash: look.stored.image, accepted: acceptedViolations }
      const accessibility = await clock.time("check", check(taken, context))

      return { accessibility, content: taken.content, ...(await describeTest(identity, taken)) }
    }

    const approved: StoredLook | null = baseline?.image
      ? { image: baseline.image, ignored: baseline.ignored }
      : previous

    const compare = async (look: Look) => approved && clock.time("compare", compareLooks(options, approved, look))

    let counted = first
    let look = createLook(first.image, first.ignored)
    let details = await examine(first, look)
    let comparison = await compare(look)

    // Once is enough for an approved look, even from another environment: it has already shown up twice.
    if (!unstable && !(comparison && passesWithoutReview(comparison))) {
      const second = await clock.time("repeat", openAndCapture(identity, mode, { settle: true }))

      if (second.status === "failed") {
        unstable = true
      } else {
        const next = createLook(second.image, second.ignored)
        const isStable = await clock.time("compare", isRepeated(options, look, next))
        // Two captures can agree although only one of them is close enough to the approved look.
        const nextComparison = isSameLook(look.stored, next.stored) ? comparison : await compare(next)

        if (!isStable || (nextComparison && passesWithoutReview(nextComparison))) {
          // The first capture may have come too early, so the one that waited for the story to settle counts.
          unstable = true
          counted = second
          look = next
          details = await examine(second, next)
          comparison = nextComparison
        }
      }
    }

    noteLateHosts(counted)

    /** Saves the images that belong to a result. */
    const describe = async (visual: VisualResult, ignored = look.stored.ignored) => {
      await clock.time("save", writeLook(blobs, look, { image: visual.image, ignored }))
      // A tolerated difference can keep the approved picture instead of the one we just took.
      const pictureSize = visual.image === look.stored.image && readPngSize(look.image)

      const outcome: StoryOutcome = {
        status: "captured",
        visual,
        ...details,
        ...(pictureSize && { pictureSize }),
        ...(ignored && { ignored })
      }

      return { outcome, viewport: counted.viewport }
    }

    const { image } = look.stored

    if (baseline?.image && approved && comparison && passesWithoutReview(comparison)) {
      // In a fresh clone, describing it brings the approved image back.
      return describe({ status: "unchanged", image: baseline.image, unstable }, findShownIgnored(approved, look))
    }

    // Approved images got their small copy when they were new, so stories that didn't change cost no time here.
    await clock.time("save", savePreview(storyPage.page, blobs, image, look.image))

    if (baseline?.image && comparison) {
      return describe({ status: "changed", image, baseline: baseline.image, comparison, unstable })
    }

    return describe({
      status: "new",
      image,
      previous: previous && comparison && { ...previous, comparison },
      unstable
    })
  }

  return {
    async capture({ identity, known }) {
      if (currentKey) {
        trace.finish(currentKey)
      }

      const startedAt = performance.now()

      currentKey = identity.key
      const { outcome, viewport } = await captureOutcome(identity, known)

      return {
        ...identity,
        durationMs: Math.round(performance.now() - startedAt),
        ...(viewport && { viewport }),
        baseline: known.baseline,
        acceptedViolations: known.acceptedViolations,
        ...(known.isFlaky && { isFlaky: true }),
        outcome,
        decisions: { image: null, violations: null }
      }
    },
    async stop() {
      await storyPage.close().catch(() => undefined)

      if (currentKey) {
        trace.finish(currentKey)
      }
    }
  }
}

function describeError<Input>(error: Input): string {
  return error instanceof Error ? error.message : String(error)
}
