import type { Browser } from "playwright"

export type BrowserName = "chromium"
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
  /** Returns a browser for one worker. Workers may share a browser. */
  connect(): Promise<Browser>
  close(): Promise<void>
}
