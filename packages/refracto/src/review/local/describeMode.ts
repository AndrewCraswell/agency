import { upperFirst } from "es-toolkit"
import { browserLabels, parseBrowserMode } from "../../contracts/browserModes.ts"
import type { RunRecord, StoryResult } from "../../contracts/runRecord.ts"
import type { Mode, Shot } from "../model.ts"

const LIGHT = "#ffffff"
const DARK = "#292929"

/** Turns `dark-mobile` into "Dark Mobile". A name with spaces or capitals was written for people, so it stays as it is. */
export function nameMode(id: string): string {
  if (/[\s\p{Lu}]/u.test(id)) {
    return id
  }

  const words = id.split(/[-_]+/).filter(Boolean)

  return words.map(upperFirst).join(" ") || id
}

function captureName(run: RunRecord, id: string): string {
  const { name: mode, browser } = parseBrowserMode(id)
  const name = nameMode(mode)

  if (browser === "webkit") {
    return `${name} (Safari, WebKit)`
  }

  return run.environment.browsers || browser !== "chromium" ? `${name} (${browserLabels[browser]})` : name
}

export function describeModes(run: RunRecord): Mode[] {
  return Object.entries(run.modes).map(([id, mode]) => ({
    id,
    name: captureName(run, id),
    ...mode.viewport,
    storyCount: run.results.filter((result) => result.mode === id && result.outcome.status !== "removed").length
  }))
}

/**
 * Describes the mode of a screenshot, with the size of the story's own screen if it chose one. Nobody knows the size of a mode
 * that is gone from the settings.
 */
export function describeModeOf(
  run: RunRecord,
  { mode, viewport }: Pick<StoryResult, "mode" | "viewport">
): Pick<Shot, "modeId" | "modeName" | "modeSize"> {
  return { modeId: mode, modeName: captureName(run, mode), modeSize: viewport ?? run.modes[mode]?.viewport ?? null }
}

/** The color behind a picture. Screenshots are opaque, so it only shows while one loads. */
export function backgroundOf(run: RunRecord, modeId: string): string {
  return run.modes[modeId]?.colorScheme === "dark" ? DARK : LIGHT
}
