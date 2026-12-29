import type { DeletableObjects, StoredObject } from "../contracts/objectStore.ts"

/** Stands in for a bucket in the cloud. */
export function memoryObjects(): DeletableObjects {
  const objects = new Map<string, StoredObject>()
  let saves = 0

  return {
    name: "memory",
    has: async (key) => objects.has(key),
    read: async (key) => objects.get(key) ?? null,
    async write(key, bytes, { replaces }) {
      if (replaces !== undefined && objects.get(key)?.version !== replaces) {
        return false
      }

      saves += 1
      objects.set(key, { bytes, version: String(saves) })

      return true
    },
    async list(prefix, limit, after = "") {
      return [...objects]
        .flatMap(([key, { version }]) => (key.startsWith(prefix) && key > after ? [{ key, version }] : []))
        .toSorted((a, b) => (a.key < b.key ? -1 : 1))
        .slice(0, limit)
    },
    async delete(keys) {
      keys.forEach((key) => objects.delete(key))
    }
  }
}
