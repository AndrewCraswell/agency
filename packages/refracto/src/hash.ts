import { createHash } from "node:crypto"
import { readdir, readFile } from "node:fs/promises"
import path from "node:path"

export function hashBytes(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex")
}

/** Hashes a list of texts, one after the other. */
export function hashTexts() {
  const hash = createHash("sha256")

  return {
    add(this: void, text: string) {
      hash.update(`${text}\n`)
    },
    finish: () => hash.digest("hex")
  }
}

/** Hashes the code in a folder, without its tests. A result only counts for as long as the code that made it. */
export async function hashCode(folder: string, { withSubfolders = false } = {}): Promise<string> {
  const files = (await readdir(folder, { recursive: withSubfolders }))
    .filter((file) => /(?<!\.d|\.test)\.[jt]s$/.test(file))
    // Every system has to get the same hash.
    .map((file) => file.split(path.sep).join("/"))
    .toSorted()

  const contents = await Promise.all(files.map(async (file) => [file, await readFile(path.join(folder, file), "utf8")]))

  return hashBytes(JSON.stringify(contents))
}
