import type { CaptureMode } from "../../contracts/captureMode.ts"
import type { RunRecord } from "../../contracts/runRecord.ts"
import type { Mode } from "../model.ts"

const LIGHT = "#ffffff"
const DARK = "#292929"

/** Names a mode's theme from its Storybook globals, or else from its color scheme. */
function describeTheme({ colorScheme, globals }: CaptureMode): string {
  const words =
    Object.values(globals ?? {})
      .join(" ")
      .replaceAll("-", " ") ||
    colorScheme ||
    "light"

  return words.charAt(0).toUpperCase() + words.slice(1)
}

export function describeModes(run: RunRecord): Mode[] {
  return Object.entries(run.modes).map(([id, mode]) => ({
    id,
    theme: describeTheme(mode),
    ...mode.viewport,
    storyCount: run.results.filter((result) => result.mode === id && result.outcome.status !== "removed").length
  }))
}

/** Names a mode the way every page does, with the exact screen size. A mode can be gone from the run's settings. */
export function labelMode(run: RunRecord, modeId: string): string {
  const mode = run.modes[modeId]

  return mode ? `${describeTheme(mode)}, ${mode.viewport.width} × ${mode.viewport.height}` : modeId
}

/** The color behind a picture. Screenshots are opaque, so it only shows while one loads. */
export function backgroundOf(run: RunRecord, modeId: string): string {
  return run.modes[modeId]?.colorScheme === "dark" ? DARK : LIGHT
}
