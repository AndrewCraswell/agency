/** How much of a PNG file holds its size. */
export const PNG_HEADER_BYTES = 24

/** Reads the size from a PNG file's header, which is much faster than decoding the image. */
export function readPngSize(bytes: Uint8Array | null): { width: number; height: number } | null {
  if (!bytes || bytes.byteLength < PNG_HEADER_BYTES) {
    return null
  }

  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

  return { width: header.getUint32(16), height: header.getUint32(20) }
}
