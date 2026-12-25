import type { CheckCache } from "../engine/accessibility.ts"
import type { FarmObjects } from "./httpObjects.ts"

/** Keeps the results of accessibility checks with a farm's other files, so that all of its machines share them. */
export function objectCache(objects: FarmObjects, folder: string): CheckCache {
  const keyFor = (key: string) => `${folder}/${key}.json`

  return {
    async read(key) {
      const saved = await objects.read(keyFor(key))

      return saved && JSON.parse(new TextDecoder().decode(saved.bytes))
    },
    async write(key, page) {
      const bytes = new TextEncoder().encode(JSON.stringify(page))
      await objects.write(keyFor(key), bytes, { contentType: "application/json", isImmutable: true })
    }
  }
}
