import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import type { Page } from "playwright"
import { browserForMode } from "../contracts/browserModes.ts"
import { parseKey } from "../contracts/captureMode.ts"
import type { AccessibilityResult, RuleDetails, Violation } from "../contracts/runRecord.ts"
import { hashBytes } from "../hash.ts"
import { compareText } from "./capturePlan.ts"
import { waitForStabilizers } from "./pageLimits.ts"
import { fingerprintPage, runAxe, type PageViolation } from "./pageScripts.ts"
import { withLimit } from "./withLimit.ts"

/** Where the engine's web server offers axe to the page. */
export const AXE_PATH = "/__refracto/axe.js"

/** Changing what Refracto keeps of a check needs a new number, so that older results aren't reused. */
const CACHE_FORMAT = 3

export interface CheckedPage {
  violations: readonly Violation[]
  /** The number of elements that pass each rule, for the rules that nothing breaks. */
  passes: Readonly<Record<string, number>>
}

/** Keeps earlier results, so an unchanged story doesn't need axe again. */
export interface CheckCache {
  /** `story` says who asks, so that a cache can have the result ready the next time. */
  read(key: string, story: string): Promise<CheckedPage | null>
  write(key: string, page: CheckedPage): Promise<void>
}

export interface AxeSource {
  version: string
  url: string
}

/**
 * Checks the story that is open on the page. Run this after the screenshot, so it can't affect the image. Each step has a
 * limit of its own, so that a late answer can't start the next step while the page already shows another story.
 */
export async function checkAccessibility(options: {
  page: Page
  story: string
  imageHash: string
  axe: AxeSource
  cache: CheckCache | null
  timeoutMs: number
}): Promise<CheckedPage & { reused: boolean }> {
  const { page, story, imageHash, axe, cache, timeoutMs } = options
  const fingerprint = cache ? await waitForStabilizers(page, page.evaluate(fingerprintPage), timeoutMs) : null
  const viewport = page.viewportSize()

  const key =
    fingerprint && !fingerprint.isPartial
      ? hashBytes(
          JSON.stringify([
            CACHE_FORMAT,
            browserForMode(parseKey(story).mode),
            page.context().browser()?.version(),
            axe.version,
            viewport,
            imageHash,
            fingerprint.hash
          ])
        )
      : null

  const known = key ? await cache?.read(key, story) : null

  if (known) {
    return { ...known, reused: true }
  }

  await withLimit(page.addScriptTag({ url: axe.url }), timeoutMs)
  const { passes, violations } = await waitForStabilizers(page, page.evaluate(runAxe), timeoutMs)
  const checked = { violations: toViolations(violations), passes }

  if (key) {
    await cache?.write(key, checked)
  }

  return { ...checked, reused: false }
}

/** Marks each violation that wasn't accepted before: a rule that is newly failing, or failing on more elements. */
export function markNewViolations(
  violations: readonly Violation[],
  accepted: Readonly<Record<string, number>>
): Extract<AccessibilityResult, { status: "checked" }>["violations"] {
  return violations.map((violation) => ({
    ...violation,
    isNew: violation.elements.length > (accepted[violation.rule] ?? 0)
  }))
}

export function countViolations(violations: readonly Violation[]): Record<string, number> {
  return Object.fromEntries(violations.map(({ rule, elements }) => [rule, elements.length]))
}

export function createFileCache(directory: string): CheckCache {
  const fileFor = (key: string) => path.join(directory, `${key}.json`)

  return {
    async read(key) {
      const content = await readFile(fileFor(key), "utf8").catch(() => null)

      try {
        const saved: unknown = content === null ? null : JSON.parse(content)

        return isCheckedPage(saved) ? saved : null
      } catch {
        // An interrupted run can leave half a file behind. Checking the story again replaces it.
        return null
      }
    },
    async write(key, page) {
      await mkdir(directory, { recursive: true })
      await writeFile(fileFor(key), JSON.stringify(page))
    }
  }
}

/** An older Refracto only kept the violations. Used today, such a result would look as if no rule had passed. */
function isCheckedPage(saved: unknown): saved is CheckedPage {
  return saved instanceof Object && "violations" in saved && "passes" in saved
}

/** Reads what axe says about rules that stories pass. A story can bring rules of its own, which aren't here. */
export async function describeRules(rules: ReadonlySet<string>): Promise<Record<string, RuleDetails>> {
  if (rules.size === 0) {
    return {}
  }

  // Loading axe takes a tenth of a second, and a run in which nothing changed doesn't need this.
  const { default: axe } = await import("axe-core")

  return Object.fromEntries(
    axe
      .getRules()
      .filter(({ ruleId }) => rules.has(ruleId))
      .map(({ help, ruleId, tags }) => [ruleId, { help, tags }])
  )
}

function toViolations(violations: readonly PageViolation[]): Violation[] {
  return violations
    .map(({ elements, ...violation }) => ({
      ...violation,
      elements: elements.map(({ target, ...element }) => ({
        ...element,
        target: target.map((part) => (Array.isArray(part) ? part.join(" >>> ") : part)).join(" ")
      }))
    }))
    .toSorted((a, b) => compareText(a.rule, b.rule))
}
