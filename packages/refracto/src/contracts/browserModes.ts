import { browsers, type CaptureBrowser, type ConfiguredModes, type CaptureModes } from "./captureMode.ts"
import { browserNames, type BrowserName } from "./captureRunner.ts"

const DEFAULT_BROWSER: CaptureBrowser = "chrome"
const BROWSER_SEPARATOR = "@"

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

export function browserModeKey(name: string, browser: CaptureBrowser): string {
  return name + BROWSER_SEPARATOR + browser
}

export function parseBrowserMode(mode: string) {
  const [name = "", suffix = DEFAULT_BROWSER, extra] = mode.split(BROWSER_SEPARATOR)
  const browser = browsers.find((choice) => choice === suffix)

  if (!browser || extra !== undefined) {
    throw new Error(`Invalid browser in mode ${mode}.`)
  }

  return { name, browser: engines[browser] }
}

/** The browser is part of every mode key, even when the project captures only one browser. */
export function browserModes(
  modes: ConfiguredModes,
  defaults: readonly CaptureBrowser[] = [DEFAULT_BROWSER]
): CaptureModes {
  return Object.fromEntries(
    Object.entries(modes).flatMap(([name, { browsers: selected = defaults, ...mode }]) =>
      selected.map((browser) => [browserModeKey(name, browser), mode])
    )
  )
}

export function browserForMode(mode: string): BrowserName {
  return parseBrowserMode(mode).browser
}

/** Order is fixed so reordering the config never changes an environment. */
export function selectedBrowsers(modes: CaptureModes): BrowserName[] {
  const selected = new Set(Object.keys(modes).map(browserForMode))

  return browserNames.filter((name) => selected.has(name))
}
