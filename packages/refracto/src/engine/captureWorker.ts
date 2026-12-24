import type { BlobStore } from "../contracts/blobStore.ts"
import type { CaptureMode, CaptureModes } from "../contracts/captureMode.ts"
import type { CaptureSession } from "../contracts/captureRunner.ts"
import type {
  AccessibilityResult,
  ImageComparison,
  StoryIdentity,
  StoryOutcome,
  StoryResult,
  VisualResult
} from "../contracts/runRecord.ts"
import type { TestRecord } from "../contracts/testRecord.ts"
import { hashBytes } from "../hash.ts"
import { checkAccessibility, markNewViolations, type AxeSource, type CheckCache } from "./accessibility.ts"
import { readBlob, writeBlob } from "./blobs.ts"
import type { ComparisonPool } from "./comparisonPool.ts"
import type { ExternalAnswer } from "./externalFiles.ts"
import { isSameFailure } from "./knownFailures.ts"
import { isStuck } from "./pageLimits.ts"
import type { PreparedStabilizers } from "./pageStabilizers.ts"
import { savePreview } from "./previews.ts"
import type { QueueWorker } from "./queue.ts"
import type { StoryBaseline } from "./storyBaseline.ts"
import { openStoryPage, type RequestWatcher, type StoryCapture, type StoryPage } from "./storyPage.ts"
import { summarizeTest } from "./summarizeTest.ts"

type StoryFailure = Extract<StoryCapture, { status: "failed" }>

export interface CaptureWorkerOptions extends Pick<RequestWatcher, "onUnreachableHost"> {
  session: CaptureSession
  siteUrl: string
  /** Where the served Storybook and the project are, to find the line of a story that failed. */
  buildDir: string
  projectDir: string
  modes: CaptureModes
  stabilizers: PreparedStabilizers
  timeoutMs: number
  /** Null when accessibility checks are off for the whole run. */
  accessibility: { axe: AxeSource; cache: CheckCache | null } | null
  blobs: BlobStore
  comparisons: ComparisonPool
  findBaseline(key: string): StoryBaseline
  /** Called when the story with this key asks for a file of the Storybook, with its path. */
  onSiteFile(file: string, key: string): void
  /** Called when the story asks another host for a file. The result is called with what that host sent. */
  onExternalRequest(host: string, key: string): (answer: ExternalAnswer) => void
  onResult?(result: StoryResult): void
}

/** Opens one browser page that captures stories one after another and compares each with its baseline. */
export async function startCaptureWorker(
  options: CaptureWorkerOptions
): Promise<QueueWorker<StoryIdentity, StoryResult>> {
  const { accessibility: checks, blobs, modes, session, siteUrl, stabilizers, timeoutMs } = options
  let currentKey = ""
  const openPage = async () =>
    openStoryPage({
      browser: await session.connect(),
      siteUrl,
      stabilizers,
      timeoutMs,
      onSiteFile: (file) => options.onSiteFile(file, currentKey),
      onExternalRequest: (host) => options.onExternalRequest(host, currentKey),
      onUnreachableHost: options.onUnreachableHost
    })
  let storyPage: StoryPage = await openPage()

  async function replacePage() {
    await storyPage.close().catch(() => undefined)
    storyPage = await openPage()
  }

  /** Captures a story. If the browser fails, a fresh page replaces the broken one, and the story gets one more try. */
  async function capture(
    identity: StoryIdentity,
    mode: CaptureMode,
    options?: { settle: boolean }
  ): Promise<StoryCapture> {
    let problem = ""

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        return await storyPage.capture(identity, mode, options)
      } catch (error) {
        problem = describeError(error)
        await replacePage()
      }
    }

    return { status: "failed", reason: "browser", message: problem, image: null, content: null, test: null }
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
    const { buildDir, projectDir } = options
    const hasFailed = status === "failed"

    return test ? { test: await summarizeTest(test, { storyId, file, projectDir, buildDir, hasFailed }) } : {}
  }

  async function captureOutcome(
    identity: StoryIdentity,
    { baseline, previous, acceptedViolations, knownFailure }: StoryBaseline
  ): Promise<StoryOutcome> {
    const mode = modes[identity.mode]!
    const isKnown = (failure: StoryFailure) => knownFailure !== null && isSameFailure(knownFailure, failure)
    let first = await capture(identity, mode)
    let unstable = false

    // On a busy computer, a play function can give up too early. `capture` has already tried again if the browser failed.
    if (first.status === "failed" && first.reason !== "browser" && !isKnown(first)) {
      const second = await capture(identity, mode, { settle: true })

      if (second.status === "captured") {
        unstable = true
        first = second
      }
    }

    if (first.status === "failed") {
      const { status, reason, message, image, content } = first

      return {
        status,
        reason,
        message,
        image: image && (await writeBlob(blobs, image)),
        content,
        isKnown: isKnown(first),
        ...(await describeTest(identity, first))
      }
    }

    /** Describes a capture. Its story has to be open still, because axe reads the page. */
    const examine = async (taken: Extract<StoryCapture, { status: "captured" }>) => {
      const hash = hashBytes(taken.image)
      const accessibility = await check(taken, { mode, imageHash: hash, accepted: acceptedViolations })

      const { image, content } = taken

      return { hash, image, details: { accessibility, content, ...(await describeTest(identity, taken)) } }
    }
    let look = await examine(first)

    // Once is enough for an approved image, even from another environment: it has already shown up twice.
    if (!unstable && look.hash !== (baseline?.image ?? previous?.image)) {
      const second = await capture(identity, mode, { settle: true })

      if (second.status === "failed") {
        unstable = true
      } else if (hashBytes(second.image) !== look.hash) {
        // The first capture may have come too early, so the one that waited for the story to settle counts.
        unstable = true
        look = await examine(second)
      }
    }

    const describe = (visual: VisualResult): StoryOutcome => ({
      status: "captured",
      visual,
      ...look.details
    })

    if (baseline?.image === look.hash) {
      // In a fresh clone, this brings the approved image back.
      await blobs.write(look.hash, look.image)

      return describe({ status: "unchanged", image: look.hash, unstable })
    }

    const compareWith = (storedHash: string) => compareWithStored(options, storedHash, look.hash, look.image)
    // Approved images got their small copy when they were new, so stories that didn't change cost no time here.
    const saveLook = async () => {
      await blobs.write(look.hash, look.image)
      await savePreview(storyPage.page, blobs, look.hash, look.image)
    }

    if (!baseline?.image) {
      await saveLook()

      return describe({
        status: "new",
        image: look.hash,
        previous: previous && { ...previous, comparison: await compareWith(previous.image) },
        unstable
      })
    }

    const comparison = await compareWith(baseline.image)

    if (comparison.status === "same") {
      return describe({ status: "unchanged", image: baseline.image, unstable })
    }

    await saveLook()

    return describe({ status: "changed", image: look.hash, baseline: baseline.image, comparison, unstable })
  }

  return {
    async run(identity: StoryIdentity): Promise<StoryResult> {
      const startedAt = performance.now()
      currentKey = identity.key
      const known = options.findBaseline(identity.key)
      const outcome = await captureOutcome(identity, known)
      const result: StoryResult = {
        ...identity,
        durationMs: Math.round(performance.now() - startedAt),
        baseline: known.baseline,
        acceptedViolations: known.acceptedViolations,
        ...(known.isFlaky && { isFlaky: true }),
        outcome,
        decisions: { image: null, violations: null }
      }
      options.onResult?.(result)

      return result
    },
    stop: () => storyPage.close().catch(() => undefined)
  }
}

async function compareWithStored(
  { blobs, comparisons }: Pick<CaptureWorkerOptions, "blobs" | "comparisons">,
  storedHash: string,
  imageHash: string,
  image: Uint8Array
): Promise<ImageComparison> {
  if (storedHash === imageHash) {
    return { status: "same" }
  }

  const stored = await readBlob(blobs, storedHash)

  if (!stored) {
    return { status: "unavailable" }
  }

  const difference = await comparisons.compare(stored, image)

  if (difference.status === "same") {
    return difference
  }

  const { diffPng, ...details } = difference

  return { ...details, diffImage: await writeBlob(blobs, diffPng) }
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
