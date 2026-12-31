import type { BlobStore } from "./contracts/blobStore.ts"
import type { CaptureFarm } from "./contracts/captureFarm.ts"
import type { CaptureBrowser, ConfiguredModes } from "./contracts/captureMode.ts"
import type { CaptureRunner } from "./contracts/captureRunner.ts"
import type { RecordStore } from "./contracts/recordStore.ts"
import type { Reporter } from "./contracts/reporter.ts"
import type { StabilizerSettings } from "./contracts/stabilizer.ts"
import type { StorybookStore } from "./contracts/storybookStore.ts"

export interface RefractoConfig {
  /** Defaults to the name in `package.json`. */
  project?: string
  /** Browsers for modes without their own list. Defaults to Chrome. Safari uses Playwright WebKit. */
  browsers?: readonly CaptureBrowser[]
  /** Named combinations of viewport, color scheme, and Storybook globals. Every story is captured in each one. */
  modes?: ConfiguredModes
  /** Defaults to true. Set it to false to turn off accessibility checks everywhere. */
  accessibility?: boolean
  /** How many stories to capture at once. Defaults to a number that suits the runner. */
  workers?: number
  /** How long one story may take to finish. Defaults to 30 seconds. */
  storyTimeoutMs?: number
  /** What keeps every picture of a story the same. Add your own by name, or set a built-in one to `false`. */
  stabilizers?: StabilizerSettings
  /**
   * The script in `package.json` that builds the Storybook. Defaults to `build-storybook` or a similar name, such as
   * `build:storybook`. A project without one uses `storybook build`.
   */
  buildScript?: string
  /** Opens the browsers of this machine. Defaults to the Chromium that Playwright installs. */
  runner?: CaptureRunner
  /** Captures on many machines in the cloud instead of in the runner's browsers. */
  farm?: CaptureFarm
  /**
   * How long a run on a farm should take at most, from the finished Storybook to the last result. Defaults to 30 seconds.
   * The farm uses as few machines as it can, so a longer time costs less.
   */
  targetMs?: number
  /** The most machines of a farm that a run may use, even if it then takes longer. Defaults to 200. */
  machines?: number
  /** Where pictures are. Leave it out with a farm, which keeps them itself. */
  blobs?: BlobStore
  records?: RecordStore
  /** Where to save the Storybook of each run. Without it, a dashboard can't open them. */
  storybooks?: StorybookStore
  reporters?: readonly Reporter[]
}

/** Gives a config file its types. */
export function defineConfig(config: RefractoConfig): RefractoConfig {
  return config
}
