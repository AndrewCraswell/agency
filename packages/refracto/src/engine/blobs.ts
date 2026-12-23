import { createHash } from "node:crypto"
import type { BlobStore } from "../contracts/blobStore.ts"

export function hashBytes(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex")
}

/** Reads a blob and checks it still matches its hash, so a damaged image never reaches a comparison. */
export async function readBlob(store: BlobStore, hash: string): Promise<Uint8Array | null> {
  const bytes = await store.read(hash)

  if (bytes && hashBytes(bytes) !== hash) {
    throw new Error(`The image ${hash} in "${store.name}" is damaged. Delete it, then run Refracto again.`)
  }

  return bytes
}

export async function writeBlob(store: BlobStore, bytes: Uint8Array): Promise<string> {
  const hash = hashBytes(bytes)
  await store.write(hash, bytes)

  return hash
}
