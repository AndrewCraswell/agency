import { createHash } from "node:crypto"
import { readdir, readFile } from "node:fs/promises"
import path from "node:path"

export function hashBytes(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex")
}

/** Hashes the code in a folder, without its tests. A result only counts for as long as the code that made it. */
export async function hashCode(folder: string): Promise<string> {
  const files = (await readdir(folder)).filter((file) => /(?<!\.d|\.test)\.[jt]s$/.test(file)).toSorted()
  const contents = await Promise.all(files.map(async (file) => [file, await readFile(path.join(folder, file), "utf8")]))

  return hashBytes(JSON.stringify(contents))
}
