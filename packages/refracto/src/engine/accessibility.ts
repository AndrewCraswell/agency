import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import type { AxeResults } from "axe-core"
import type { Page } from "playwright"
import type { AccessibilityResult, Violation } from "../contracts/runRecord.ts"
import { hashBytes } from "./blobs.ts"
import { compareText } from "./capturePlan.ts"
import { fingerprintPage, runAxe } from "./pageScripts.ts"

/** Where the engine's web server offers axe to the page. */
export const AXE_PATH = "/__refracto/axe.js"

const HTML_LIMIT = 500

/** Keeps earlier results, so an unchanged story doesn't need axe again. */
export interface ViolationCache {
  read(key: string): Promise<Violation[] | null>
  write(key: string, violations: readonly Violation[]): Promise<void>
}

export interface AxeSource {
  version: string
  url: string
}

/** Checks the story that is open on the page. Run this after the screenshot, so it can't affect the image. */
export async function checkAccessibility(options: {
  page: Page
  imageHash: string
  axe: AxeSource
  cache: ViolationCache | null
}): Promise<{ violations: readonly Violation[]; reused: boolean }> {
  const { page, imageHash, axe, cache } = options
  const fingerprint = cache ? await page.evaluate(fingerprintPage) : null
  const viewport = page.viewportSize()
  const key =
    fingerprint && !fingerprint.isPartial
      ? hashBytes(JSON.stringify([axe.version, viewport, imageHash, fingerprint.hash]))
      : null
  const known = key ? await cache?.read(key) : null

  if (known) {
    return { violations: known, reused: true }
  }

  await page.addScriptTag({ url: axe.url })
  const { violations: found } = await page.evaluate(runAxe)
  const violations = toViolations(found)

  if (key) {
    await cache?.write(key, violations)
  }

  return { violations, reused: false }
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

export function createFileCache(directory: string): ViolationCache {
  const fileFor = (key: string) => path.join(directory, `${key}.json`)

  return {
    async read(key) {
      const content = await readFile(fileFor(key), "utf8").catch(() => null)

      try {
        return content === null ? null : (JSON.parse(content) as Violation[])
      } catch {
        // An interrupted run can leave half a file behind. Checking the story again replaces it.
        return null
      }
    },
    async write(key, violations) {
      await mkdir(directory, { recursive: true })
      await writeFile(fileFor(key), JSON.stringify(violations))
    }
  }
}

function toViolations(violations: AxeResults["violations"]): Violation[] {
  return violations
    .map(({ id, impact, help, helpUrl, nodes }) => ({
      rule: id,
      impact: impact ?? "unknown",
      help,
      helpUrl,
      elements: nodes.map(({ target, html }) => ({
        target: target.map((part) => (Array.isArray(part) ? part.join(" >>> ") : part)).join(" "),
        html: html.slice(0, HTML_LIMIT)
      }))
    }))
    .toSorted((a, b) => compareText(a.rule, b.rule))
}
