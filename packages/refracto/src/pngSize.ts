/** How much of a PNG file holds its size. */
const PNG_HEADER_BYTES = 24

/** Reads the size from a PNG file's header, which is much faster than decoding the image. */
export function readPngSize(bytes: Uint8Array | null): { width: number; height: number } | null {
  if (!bytes || bytes.byteLength < PNG_HEADER_BYTES) {
    return null
  }

  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

  return { width: header.getUint32(16), height: header.getUint32(20) }
}

/** A plain lossless WebP stores the last bits of its height in byte 25. */
export const PICTURE_HEADER_BYTES = 25

export function isWebp(bytes: Uint8Array): boolean {
  const text = (start: number) => String.fromCharCode(...bytes.subarray(start, start + 4))

  return text(0) === "RIFF" && text(8) === "WEBP"
}

export function pictureType(bytes: Uint8Array): string {
  return isWebp(bytes) ? "image/webp" : "image/png"
}

export function readPictureSize(bytes: Uint8Array | null) {
  if (!bytes || !isWebp(bytes)) {
    return readPngSize(bytes)
  }

  // The publisher writes a single VP8L chunk, without metadata or animation.
  if (
    bytes.length < PICTURE_HEADER_BYTES ||
    String.fromCharCode(...bytes.subarray(12, 16)) !== "VP8L" ||
    bytes[20] !== 0x2f
  ) {
    return null
  }

  const bits = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(21, true)

  // The two 14-bit fields store width minus one, followed by height minus one.
  const range = 2 ** 14

  return { width: 1 + (bits % range), height: 1 + (Math.floor(bits / range) % range) }
}
