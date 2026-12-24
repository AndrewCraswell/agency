import { readFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { hashBytes, hashCode } from "../hash.ts"

/**
 * Identifies everything but the Storybook, its modes, and the browser that decides how a capture turns out: Refracto's
 * own code, the packages it captures with, and the settings.
 */
export async function identifySettings(settings: { accessibility: boolean; timeoutMs: number }): Promise<string> {
  const { accessibility, timeoutMs } = settings
  const parts = await Promise.all([hashCode(import.meta.dirname), readVersion("axe-core"), readVersion("playwright")])

  return hashBytes(JSON.stringify([...parts, accessibility, timeoutMs]))
}

export async function readVersion(packageName: string): Promise<string> {
  const file = createRequire(import.meta.url).resolve(`${packageName}/package.json`)
  const { version } = JSON.parse(await readFile(file, "utf8")) as { version: string }

  return version
}
