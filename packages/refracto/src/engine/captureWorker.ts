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
import { checkAccessibility, markNewViolations, type AxeSource, type ViolationCache } from "./accessibility.ts"
import { hashBytes, readBlob, writeBlob } from "./blobs.ts"
import type { ComparisonPool } from "./comparisonPool.ts"
import { isSameFailure } from "./knownFailures.ts"
import type { QueueWorker } from "./queue.ts"
import type { StoryBaseline } from "./storyBaseline.ts"
import { openStoryPage, type HostWatcher, type StoryCapture, type StoryPage } from "./storyPage.ts"

type StoryFailure = Extract<StoryCapture, { status: "failed" }>

export interface CaptureWorkerOptions extends HostWatcher {
  session: CaptureSession
  siteUrl: string
  modes: CaptureModes
  timeoutMs: number
  /** Null when accessibility checks are off for the whole run. */
  accessibility: { axe: AxeSource; cache: ViolationCache | null } | null
  blobs: BlobStore
  comparisons: ComparisonPool
  findBaseline(key: string): StoryBaseline
  onResult?(result: StoryResult): void
}

/** Opens one browser page that captures stories one after another and compares each with its baseline. */
export async function startCaptureWorker(
  options: CaptureWorkerOptions
): Promise<QueueWorker<StoryIdentity, StoryResult>> {
  const { accessibility: checks, blobs, modes, session, siteUrl, timeoutMs } = options
  const openPage = async () =>
    openStoryPage({
      browser: await session.connect(),
      siteUrl,
      timeoutMs,
      onExternalHost: options.onExternalHost,
      onUnreachableHost: options.onUnreachableHost
    })
  let storyPage: StoryPage = await openPage()

  /** Captures a story. If the browser fails, a fresh page replaces the broken one, and the story gets one more try. */
  async function capture(identity: StoryIdentity, mode: CaptureMode): Promise<StoryCapture> {
    let problem = ""

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        return await storyPage.capture(identity, mode)
      } catch (error) {
        problem = describeError(error)
        await storyPage.close().catch(() => undefined)
        storyPage = await openPage()
      }
    }

    return { status: "failed", reason: "browser", message: problem, image: null, content: null }
  }

  /** Captures a story again and returns its image, or null if the story failed this time. */
  async function captureAgain(identity: StoryIdentity, mode: CaptureMode) {
    const second = await capture(identity, mode)

    return second.status === "captured" ? { hash: hashBytes(second.image), image: second.image } : null
  }

  async function check(
    first: Extract<StoryCapture, { status: "captured" }>,
    context: { mode: CaptureMode; imageHash: string; accepted: Readonly<Record<string, number>> }
  ): Promise<AccessibilityResult> {
    if (!checks || context.mode.accessibility === false || !first.accessibility.enabled) {
      return { status: "off" }
    }

    try {
      const { violations, reused } = await checkAccessibility({
        page: storyPage.page,
        imageHash: context.imageHash,
        ...checks
      })

      return {
        status: "checked",
        reused,
        strict: first.accessibility.strict,
        violations: markNewViolations(violations, context.accepted)
      }
    } catch (error) {
      return { status: "failed", message: describeError(error) }
    }
  }

  async function captureOutcome(
    identity: StoryIdentity,
    { baseline, previous, acceptedViolations, knownFailure }: StoryBaseline
  ): Promise<StoryOutcome> {
    const mode = modes[identity.mode]!
    const isKnown = (failure: StoryFailure) => knownFailure !== null && isSameFailure(knownFailure, failure)
    let first = await capture(identity, mode)
    // On a busy computer, a play function can give up too early. `capture` has already tried again if the browser failed.
    const needsSecondTry = first.status === "failed" && first.reason !== "browser" && !isKnown(first)

    if (needsSecondTry) {
      const second = await capture(identity, mode)
      first = second.status === "captured" ? second : first
    }

    if (first.status === "failed") {
      return { ...first, image: first.image && (await writeBlob(blobs, first.image)), isKnown: isKnown(first) }
    }

    const { content } = first
    const imageHash = hashBytes(first.image)
    const accessibility = await check(first, { mode, imageHash, accepted: acceptedViolations })
    const describe = (visual: VisualResult): StoryOutcome => ({
      status: "captured",
      visual: needsSecondTry ? { ...visual, unstable: true } : visual,
      accessibility,
      content
    })

    if (baseline?.image === imageHash) {
      // In a fresh clone, this brings the approved image back.
      await blobs.write(imageHash, first.image)

      return describe({ status: "unchanged", image: imageHash, unstable: false })
    }

    if (!baseline?.image) {
      await blobs.write(imageHash, first.image)
      // An image that was approved in another environment has already shown up twice.
      const unstable = previous?.image !== imageHash && (await captureAgain(identity, mode))?.hash !== imageHash

      return describe({
        status: "new",
        image: imageHash,
        previous: previous && {
          ...previous,
          comparison: await compareWithStored(options, previous.image, imageHash, first.image)
        },
        unstable
      })
    }

    const second = await captureAgain(identity, mode)

    if (second?.hash === baseline.image) {
      await blobs.write(second.hash, second.image)

      return describe({ status: "unchanged", image: second.hash, unstable: true })
    }

    const comparison = await compareWithStored(options, baseline.image, imageHash, first.image)
    const unstable = second?.hash !== imageHash

    if (comparison.status === "same") {
      return describe({ status: "unchanged", image: baseline.image, unstable })
    }

    await blobs.write(imageHash, first.image)

    return describe({ status: "changed", image: imageHash, baseline: baseline.image, comparison, unstable })
  }

  return {
    async run(identity: StoryIdentity): Promise<StoryResult> {
      const startedAt = performance.now()
      const known = options.findBaseline(identity.key)
      const outcome = await captureOutcome(identity, known)
      const result: StoryResult = {
        ...identity,
        durationMs: Math.round(performance.now() - startedAt),
        baseline: known.baseline,
        acceptedViolations: known.acceptedViolations,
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
