import type { Browser } from "playwright"

export const browserNames = ["chromium", "firefox", "webkit", "edge"] as const

export type BrowserName = (typeof browserNames)[number]

export type OperatingSystem = "windows" | "linux" | "macos"

/** Decides where browsers run. */
export interface CaptureRunner {
  name: string
  defaultWorkers: number
  /** A runner that can't apply `launchArgs` still works: its images get their own environment. */
  open(request: { browser: BrowserName; launchArgs: readonly string[] }): Promise<CaptureSession>
}

export interface CaptureSession {
  /** The system the browsers run on, which may not be this one. */
  os: OperatingSystem
  /**
   * Identifies all that decides how these browsers draw, such as the container's image. Without it, nothing captured
   * here can take the place of a later capture.
   */
  rendererId?: string
  /** Returns a browser for one worker. Workers may share a browser. */
  connect(): Promise<Browser>
  close(): Promise<void>
}
