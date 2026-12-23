/** A named way to render every story. */
export interface CaptureMode {
  viewport: { width: number; height: number }
  colorScheme?: "light" | "dark"
  /** Storybook globals, such as `{ theme: "dark" }`. */
  globals?: Readonly<Record<string, string>>
  /** Set to false to skip accessibility checks in this mode. */
  accessibility?: boolean
}

export type CaptureModes = Readonly<Record<string, CaptureMode>>
