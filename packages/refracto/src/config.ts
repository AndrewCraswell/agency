import type { BlobStore } from "./contracts/blobStore.ts"
import type { CaptureFarm } from "./contracts/captureFarm.ts"
import type { CaptureModes } from "./contracts/captureMode.ts"
import type { CaptureRunner } from "./contracts/captureRunner.ts"
import type { PackageManager } from "./contracts/packageManager.ts"
import type { RecordStore } from "./contracts/recordStore.ts"
import type { Reporter } from "./contracts/reporter.ts"
import type { StabilizerSettings } from "./contracts/stabilizer.ts"
import type { StorybookBuilder } from "./contracts/storybookBuilder.ts"
import type { StorybookStore } from "./contracts/storybookStore.ts"

export interface RefractoConfig {
  /** Defaults to the name in `package.json`. */
  project?: string
  /** Named combinations of viewport, color scheme, and Storybook globals. Every story is captured in each one. */
  modes?: CaptureModes
  /** Defaults to true. Set it to false to turn off accessibility checks everywhere. */
  accessibility?: boolean
  /** How many stories to capture at once. Defaults to a number that suits the runner. */
  workers?: number
  /** How long one story may take to finish. Defaults to 30 seconds. */
  storyTimeoutMs?: number
  /** What keeps every picture of a story the same. Add your own by name, or set a built-in one to `false`. */
  stabilizers?: StabilizerSettings
  builder?: StorybookBuilder
  packageManager?: PackageManager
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
  /** Where pictures are. With a farm, this has to be the place where the farm keeps them, which is also the default. */
  blobs?: BlobStore
  records?: RecordStore
  /** Where `refracto follow` saves the Storybook of each run. Without it, a dashboard can't open them. */
  storybooks?: StorybookStore
  reporters?: readonly Reporter[]
}

/** Gives a config file its types. */
export function defineConfig(config: RefractoConfig): RefractoConfig {
  return config
}
