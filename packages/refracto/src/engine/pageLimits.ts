import type { Page } from "playwright"
import { withLimit } from "./withLimit.ts"

/** How long a page that isn't stuck can take to answer on a busy computer. */
export const RESPONSE_LIMIT_MS = 2000

/** Waits for a page script that runs stabilizers. When one of them never finishes, the error names it. */
export async function waitForStabilizers<T>(page: Page, script: Promise<T>, timeoutMs: number): Promise<T> {
  try {
    return await withLimit(script, timeoutMs)
  } catch (error) {
    // None is running anymore when the script itself failed.
    const running = page.evaluate(() => globalThis.__REFRACTO_STABILIZERS__?.current() ?? null)
    const name = await withLimit(running, RESPONSE_LIMIT_MS).catch(() => null)

    throw name === null ? error : new Error(describeUnfinished(name, timeoutMs), { cause: error })
  }
}

export function describeUnfinished(stabilizer: string, timeoutMs: number): string {
  return `The stabilizer "${stabilizer}" didn't finish within ${timeoutMs / 1000} seconds.`
}

/** Whether the page can't run scripts anymore, for example because of an endless loop. */
export async function isStuck(page: Page): Promise<boolean> {
  return withLimit(
    page.evaluate(() => false),
    RESPONSE_LIMIT_MS
  ).catch(() => true)
}
