export const browsers = ["chrome", "firefox", "safari", "edge"] as const

export type CaptureBrowser = (typeof browsers)[number]

/** How large the window is that a story is drawn in. */
export interface Viewport {
  width: number
  height: number
}

/** A named way to render every story. */
export interface CaptureMode {
  /** A story that chooses its own screen in Storybook, with the global `viewport`, gets that one instead. */
  viewport: Viewport
  colorScheme?: "light" | "dark"
  /** Storybook globals, such as `{ theme: "dark" }`. */
  globals?: Readonly<Record<string, string>>
  /** Set to false to skip accessibility checks in this mode. */
  accessibility?: boolean
}

export interface ConfiguredMode extends CaptureMode {
  /** Replaces the project's list for this mode. Safari uses Playwright WebKit. */
  browsers?: readonly CaptureBrowser[]
}

export type ConfiguredModes = Readonly<Record<string, ConfiguredMode>>

export type CaptureModes = Readonly<Record<string, CaptureMode>>

const MODE_SEPARATOR = "/"

export function captureKey(storyId: string, mode: string): string {
  return storyId + MODE_SEPARATOR + mode
}

export function parseKey(key: string) {
  const [storyId = "", mode = ""] = key.split(MODE_SEPARATOR, 2)

  return { storyId, mode }
}
