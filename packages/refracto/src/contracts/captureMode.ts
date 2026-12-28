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

export type CaptureModes = Readonly<Record<string, CaptureMode>>
