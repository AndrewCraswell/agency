import type { BaselineEntry, BaselineManifest } from "../contracts/baselines.ts"
import type { BlobStore } from "../contracts/blobStore.ts"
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
import type { CaptureMode, CaptureModes } from "./capturePlan.ts"
import type { ComparisonPool } from "./comparisonPool.ts"
import type { QueueWorker } from "./queue.ts"
import { openStoryPage, type StoryCapture, type StoryPage } from "./storyPage.ts"

export interface CaptureWorkerOptions {
  session: CaptureSession
  siteUrl: string
  modes: CaptureModes
  timeoutMs: number
  /** Null when accessibility checks are off for the whole run. */
  accessibility: { axe: AxeSource; cache: ViolationCache | null } | null
  blobs: BlobStore
  comparisons: ComparisonPool
  manifest: BaselineManifest | null
  previous: BaselineManifest | null
  onExternalHost(host: string): void
  onResult?(result: StoryResult): void
}

/** Opens one browser page that captures stories one after another and compares each with its baseline. */
export async function startCaptureWorker(
  options: CaptureWorkerOptions
): Promise<QueueWorker<StoryIdentity, StoryResult>> {
  const { accessibility: checks, blobs, manifest, modes, previous, session, siteUrl, timeoutMs } = options
  const openPage = async () =>
    openStoryPage({ browser: await session.connect(), siteUrl, timeoutMs, onExternalHost: options.onExternalHost })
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

    return { status: "failed", reason: "browser", message: problem }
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
        accepted: context.accepted,
        violations: markNewViolations(violations, context.accepted)
      }
    } catch (error) {
      return { status: "failed", message: describeError(error) }
    }
  }

  async function captureOutcome(identity: StoryIdentity, baseline: BaselineEntry | null): Promise<StoryOutcome> {
    const mode = modes[identity.mode]!
    const previousEntry = previous?.entries[identity.key] ?? null
    const first = await capture(identity, mode)

    if (first.status === "failed") {
      return first
    }

    const imageHash = hashBytes(first.image)
    const accessibility = await check(first, {
      mode,
      imageHash,
      accepted: (baseline ?? previousEntry)?.violations ?? {}
    })

    if (baseline?.image === imageHash) {
      return { status: "captured", accessibility, visual: { status: "unchanged", image: imageHash, unstable: false } }
    }

    if (!baseline?.image) {
      await blobs.write(imageHash, first.image)
      const visual: VisualResult = {
        status: "new",
        image: imageHash,
        previous: previousEntry?.image
          ? {
              image: previousEntry.image,
              comparison: await compareWithStored(options, previousEntry.image, imageHash, first.image)
            }
          : null
      }

      return { status: "captured", accessibility, visual }
    }

    const second = await capture(identity, mode)
    const secondHash = second.status === "captured" ? hashBytes(second.image) : null

    if (secondHash === baseline.image) {
      return { status: "captured", accessibility, visual: { status: "unchanged", image: secondHash, unstable: true } }
    }

    const comparison = await compareWithStored(options, baseline.image, imageHash, first.image)
    const unstable = secondHash !== imageHash

    if (comparison.status === "same") {
      return { status: "captured", accessibility, visual: { status: "unchanged", image: baseline.image, unstable } }
    }

    await blobs.write(imageHash, first.image)

    return {
      status: "captured",
      accessibility,
      visual: { status: "changed", image: imageHash, baseline: baseline.image, comparison, unstable }
    }
  }

  return {
    async run(identity: StoryIdentity): Promise<StoryResult> {
      const startedAt = performance.now()
      const baseline = manifest?.entries[identity.key] ?? null
      const outcome = await captureOutcome(identity, baseline)
      const result: StoryResult = {
        ...identity,
        durationMs: Math.round(performance.now() - startedAt),
        baseline,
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
