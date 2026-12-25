import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import path from "node:path"
import type { StabilizerSettings } from "../contracts/stabilizer.ts"
import { hashBytes, hashCode } from "../hash.ts"

/**
 * Identifies everything but the Storybook, its modes, and the browser that decides how a capture turns out: Refracto's
 * own code, the packages it captures with, and the settings.
 */
export async function identifySettings(settings: {
  accessibility: boolean
  stabilizers: StabilizerSettings
  timeoutMs: number
}): Promise<string> {
  const { accessibility, stabilizers, timeoutMs } = settings

  const parts = await Promise.all([
    hashCode(import.meta.dirname),
    hashCode(path.join(import.meta.dirname, "stabilizers")),
    readVersion("axe-core"),
    readVersion("playwright")
  ])

  return hashBytes(
    JSON.stringify([...parts, stabilizers, accessibility, timeoutMs], <Value>(_key: string, value: Value) =>
      // The functions of the project's own stabilizers.
      value instanceof Function ? value.toString() : value
    )
  )
}

export async function readVersion(packageName: string): Promise<string> {
  const file = createRequire(import.meta.url).resolve(`${packageName}/package.json`)
  const { version }: { version: string } = JSON.parse(await readFile(file, "utf8"))

  return version
}
