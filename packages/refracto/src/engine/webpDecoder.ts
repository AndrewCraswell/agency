/** The CLI runs on hosts without the farm image's native decoder. */
export async function decodeWebp(bytes: Uint8Array): Promise<Buffer> {
  const { default: sharp } = await import("sharp")

  return sharp(bytes).ensureAlpha().raw().toBuffer()
}
