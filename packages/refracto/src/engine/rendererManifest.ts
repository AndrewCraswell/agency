import { isEqual } from "es-toolkit"
import type { RendererManifest } from "../contracts/captureFarm.ts"
import type { BrowserName } from "../contracts/captureRunner.ts"
import type { CaptureCrew } from "./captureCrew.ts"
import { combinedEnvironment } from "./combinedEnvironment.ts"

/** Project the measured image onto the requested browsers, preserving the full run identity even on partial captures. */
export function selectRenderer(manifest: RendererManifest, browsers: readonly BrowserName[]) {
  const measured = manifest.environment.browsers ?? [manifest.environment]
  const selected = measured.filter((item) => browsers.includes(item.browser))

  if (
    !browsers.length ||
    selected.length !== browsers.length ||
    new Set(selected.map((item) => item.browser)).size !== browsers.length
  ) {
    return null
  }

  return { environment: combinedEnvironment(selected), rendererId: manifest.rendererId + " " + manifest.digest }
}

export function verifyRenderer(
  manifest: RendererManifest,
  browsers: readonly BrowserName[],
  crew: Pick<CaptureCrew, "environment" | "rendererId">
) {
  if (
    crew.rendererId !== manifest.rendererId ||
    !isEqual(crew.environment, selectRenderer(manifest, browsers)?.environment)
  ) {
    throw new Error(
      "The capture machine differs from the deployed renderer manifest. Rebuild the manifest and rerun the check."
    )
  }
}
