import { browsers, type CaptureBrowser, type ConfiguredModes, type CaptureModes } from "./captureMode.ts"
import { browserNames, type BrowserName } from "./captureRunner.ts"

const engines: Record<CaptureBrowser, BrowserName> = {
  chrome: "chromium",
  firefox: "firefox",
  safari: "webkit",
  edge: "edge"
}

export const browserLabels: Record<BrowserName, string> = {
  chromium: "Chrome",
  firefox: "Firefox",
  webkit: "Safari (WebKit)",
  edge: "Edge"
}

/**
 * A browser is part of the mode's identity everywhere, from the task queue to approval. Chrome keeps the
 * unsuffixed key even when another browser is added. Configured mode names cannot contain @.
 */
export function browserModes(modes: ConfiguredModes, defaults: readonly CaptureBrowser[] = ["chrome"]): CaptureModes {
  return Object.fromEntries(
    Object.entries(modes).flatMap(([name, { browsers: selected = defaults, ...mode }]) =>
      selected.map((browser) => [browser === "chrome" ? name : `${name}@${browser}`, mode])
    )
  )
}

export function browserForMode(mode: string): BrowserName {
  const suffix = mode.split("@")[1]
  const browser = browsers.find((name) => name === suffix)

  return browser ? engines[browser] : "chromium"
}

/** Order is fixed so reordering the config never changes an environment. */
export function selectedBrowsers(modes: CaptureModes): BrowserName[] {
  const selected = new Set(Object.keys(modes).map(browserForMode))

  return browserNames.filter((name) => selected.has(name))
}
