import type { DeletableObjects, ObjectVersion } from "@better-apps/refracto/contracts/objectStore"

/** The most that R2 lists or deletes at once. */
const PAGE_SIZE = 1000

/** The parts of Cloudflare's own type for a bucket that Refracto uses. */
export interface R2Bucket {
  head(key: string): Promise<object | null>
  get(
    key: string,
    options?: { range?: { offset: number; length: number } }
  ): Promise<{ etag: string; arrayBuffer(): Promise<ArrayBuffer> } | null>
  /** Returns null when the object no longer has the expected version. */
  put(
    key: string,
    value: Uint8Array,
    options: { httpMetadata: { contentType: string; cacheControl?: string }; onlyIf?: { etagMatches: string } }
  ): Promise<object | null>
  list(options: { prefix: string; limit: number; cursor?: string; startAfter?: string }): Promise<{
    objects: readonly { key: string; etag: string }[]
    truncated: boolean
    cursor?: string
  }>
  delete(keys: string[]): Promise<void>
}

/** Keeps files in the bucket that is connected to a Worker. That needs no keys, and is faster than R2's address. */
export function r2Binding(bucket: R2Bucket): DeletableObjects {
  return {
    name: "Cloudflare R2",
    has: async (key) => (await bucket.head(key)) !== null,
    async read(key, length) {
      const stored = await bucket.get(key, length === undefined ? undefined : { range: { offset: 0, length } })

      return stored && { bytes: new Uint8Array(await stored.arrayBuffer()), version: stored.etag }
    },
    async write(key, bytes, { contentType, isImmutable, replaces }) {
      const saved = await bucket.put(key, bytes, {
        httpMetadata: { contentType, ...(isImmutable && { cacheControl: "public, max-age=31536000, immutable" }) },
        ...(replaces !== undefined && { onlyIf: { etagMatches: replaces } })
      })

      return saved !== null
    },
    async list(prefix, limit, after) {
      const found: ObjectVersion[] = []
      let cursor: string | undefined

      do {
        const page = await bucket.list({
          prefix,
          limit: Math.min(limit - found.length, PAGE_SIZE),
          cursor,
          startAfter: after
        })

        found.push(...page.objects.map(({ key, etag }) => ({ key, version: etag })))
        cursor = page.truncated ? page.cursor : undefined
      } while (cursor && found.length < limit)

      return found
    },
    async delete(keys) {
      for (let start = 0; start < keys.length; start += PAGE_SIZE) {
        await bucket.delete(keys.slice(start, start + PAGE_SIZE))
      }
    }
  }
}
