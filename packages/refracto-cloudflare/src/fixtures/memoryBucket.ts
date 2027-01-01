import type { R2Bucket } from "../r2Binding.ts"

const MOST_LISTED = 2
const MOST_DELETED = 1000

/** Stands in for a bucket that is connected to a Worker. It lists two objects at a time. */
export function memoryBucket(): R2Bucket {
  const objects = new Map<string, { etag: string; value: Uint8Array; customMetadata?: Record<string, string> }>()
  let saves = 0

  return {
    head: async (key) => objects.get(key) ?? null,
    async get(key, { range } = {}) {
      const stored = objects.get(key)

      return stored
        ? {
            etag: stored.etag,
            ...(stored.customMetadata && { customMetadata: stored.customMetadata }),
            arrayBuffer: async () => new Uint8Array(stored.value.slice(0, range?.length)).buffer
          }
        : null
    },
    async put(key, value, { onlyIf, customMetadata }) {
      if (onlyIf && ("etagMatches" in onlyIf ? objects.get(key)?.etag !== onlyIf.etagMatches : objects.has(key))) {
        return null
      }

      saves += 1
      const saved = { etag: String(saves), value, ...(customMetadata && { customMetadata }) }
      objects.set(key, saved)

      return saved
    },
    async list({ prefix, limit, startAfter = "", cursor = startAfter }) {
      const matching = [...objects.keys()].filter((key) => key.startsWith(prefix) && key > cursor).toSorted()
      const keys = matching.slice(0, Math.min(limit, MOST_LISTED))

      return {
        objects: keys.map((key) => ({ key, etag: objects.get(key)!.etag })),
        truncated: keys.length < matching.length,
        cursor: keys.at(-1)
      }
    },
    async delete(keys) {
      if (keys.length > MOST_DELETED) {
        throw new Error("R2 deletes up to 1,000 objects at once.")
      }

      keys.forEach((key) => objects.delete(key))
    }
  }
}
