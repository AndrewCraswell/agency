import type { StoredObject } from "@better-apps/refracto/contracts/objectStore"

type Packed = { bytes: Uint8Array; metadata?: Record<string, string> }

/** Compress immutable text assets before publishing them to R2. */
export async function pack(bytes: Uint8Array, contentType: string): Promise<Packed> {
  if (bytes.length < 1024 || !/^(?:image\/svg\+xml|application\/json|text\/)/.test(contentType)) {
    return { bytes }
  }

  const stream = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(new CompressionStream("gzip"))
  const compressed = await new Response(stream).bytes()

  if (compressed.length + 128 >= bytes.length) {
    return { bytes }
  }

  return {
    bytes: compressed,
    metadata: { refracto: "gzip" }
  }
}

export async function unpack(
  stored: StoredObject,
  metadata: Record<string, string> | undefined,
  length: number | undefined,
  readWhole: () => Promise<StoredObject | null>
): Promise<StoredObject | null> {
  if (metadata?.refracto !== "gzip") {
    return stored
  }

  if (length !== undefined) {
    const full = await readWhole()

    return full && { ...full, bytes: full.bytes.subarray(0, length) }
  }

  const stream = new Blob([new Uint8Array(stored.bytes)]).stream().pipeThrough(new DecompressionStream("gzip"))

  return { ...stored, bytes: await new Response(stream).bytes() }
}
