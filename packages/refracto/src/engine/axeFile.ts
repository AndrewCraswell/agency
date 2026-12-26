import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import path from "node:path"
import { readVersion } from "./captureSettings.ts"

/** Reads the script that checks a page, as the browser gets it. */
export async function readAxe(): Promise<{ version: string; source: Uint8Array }> {
  const directory = path.dirname(createRequire(import.meta.url).resolve("axe-core/package.json"))
  const [source, version] = await Promise.all([readFile(path.join(directory, "axe.min.js")), readVersion("axe-core")])

  return { source, version }
}
