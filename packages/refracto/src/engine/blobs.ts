import { once } from "es-toolkit"
import type { BlobStore } from "../contracts/blobStore.ts"
import { hashBytes } from "../hash.ts"
import { PICTURE_HEADER_BYTES, readPictureSize } from "../pngSize.ts"

export async function hasBlob(store: BlobStore, hash: string): Promise<boolean> {
  return store.has ? store.has(hash) : Boolean(readPictureSize(await store.read(hash, PICTURE_HEADER_BYTES)))
}

/** Scope both the inventory and in-flight lookups to one selection or publication. */
export function imagePresence(store: BlobStore) {
  const inventory = once(async () => store.inventory?.())
  const found = new Map<string, Promise<boolean>>()

  async function lookup(hash: string) {
    const contains = await inventory()

    return contains ? contains(hash) : hasBlob(store, hash)
  }

  return (hash: string) => {
    const answer = found.get(hash) ?? lookup(hash)
    found.set(hash, answer)

    return answer
  }
}

export async function writeBlob(store: BlobStore, bytes: Uint8Array): Promise<string> {
  const hash = hashBytes(bytes)
  await store.write(hash, bytes)

  return hash
}
