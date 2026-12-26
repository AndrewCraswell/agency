import type { FarmObjects } from "./httpObjects.ts"

const LOOK_AGAIN_MS = 100

/** Waits until the farm has a file that is still being uploaded. Rejects when it takes too long. */
export async function waitForObject(objects: FarmObjects, key: string, limitMs = 120_000): Promise<void> {
  const startedAt = Date.now()

  while (!(await objects.has(key))) {
    if (Date.now() - startedAt >= limitMs) {
      throw new Error(`The upload of ${key} took longer than ${limitMs / 1000} seconds.`)
    }

    await new Promise((resolve) => setTimeout(resolve, LOOK_AGAIN_MS))
  }
}
