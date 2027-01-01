import { createRequire } from "node:module"

// Each comparison has its own thread. Decode into the final RGBA buffer there.
const load = createRequire(import.meta.url)

export async function decodeWebp(bytes: Uint8Array): Promise<Buffer> {
  const decode: (input: Uint8Array) => Buffer = load("/app/webp.node")

  return decode(bytes)
}
