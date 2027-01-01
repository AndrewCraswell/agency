import type { CaptureEnvironment } from "./baselines.ts"
import type { ImageStore } from "./blobStore.ts"
import type { BrowserName } from "./captureRunner.ts"

/**
 * Many machines somewhere else that capture a run together. A farm only moves files and text. What the machines do is in
 * the program that each run brings along, so a farm works with every version of Refracto.
 */
export interface CaptureFarm {
  /** Measured by a trusted image build, scoped to the deployed digest. */
  renderer?(this: void): Promise<RendererManifest | null>
  name: string
  /** Where its machines find approved pictures, and save new ones. */
  images: ImageStore
  /** Opens a session. Machines start once the farm has the program and the main Storybook package. */
  open(request: FarmRequest): Promise<FarmSession>
}

export interface RendererManifest {
  digest: string
  rendererId: string
  environment: CaptureEnvironment
}

export type BrowserCounts = Partial<Record<BrowserName, number>>

export interface FarmRequest {
  /** Planned captures by browser before the farm knows which stories changed. */
  browserCounts?: BrowserCounts
  /** How long the run should take at most, from the finished Storybook to the last answer. */
  targetMs: number
  /** Never more than this many, even if the run then takes longer. The farm uses as few as it can. */
  machines: number
  /** Whether it is about only some of the stories, such as those that changed since an earlier run. That is usually little. */
  isPartial: boolean
  /** The program that every machine runs, as the machines of this farm expect it. */
  program: Uint8Array
}

/** The machines of one run. */
export interface FarmSession {
  /** How many machines it starts with. The farm changes that when it knows the tasks, and when they take longer. */
  machines: number
  /** Resolves with the environment once every requested browser is ready. Rejects when no machine can start. */
  waitForMachine(): Promise<string>
  /**
   * Sends what every machine needs, so that they can get ready before there is work. The files in `later` can follow after
   * the tasks. If they can't be sent, reading the answers rejects, unless all tasks are done by then.
   */
  prepare(run: FarmPreparation): Promise<void>
  /**
   * Shares the tasks between the machines, and returns each answer as soon as it is there, in any order. A farm can
   * remember how long each took and start with the longest. Until then, those belong at the start. A slow machine's task
   * can be done twice, but only its first answer comes back. The machines start with `tasks` while `more` isn't known yet.
   * Resolves as soon as the farm has all of them. Reading the answers rejects when a task can't be done.
   */
  share(tasks: Iterable<FarmTask>, more: Promise<Iterable<FarmTask>> | null): Promise<AsyncIterable<string>>
  /** Stops every machine that still runs. */
  close(): Promise<void>
}

export interface FarmTask {
  browser?: BrowserName
  /** Stays the same from run to run. */
  name: string
  text: string
}

export interface FarmPreparation {
  files: Uint8Array
  /** More files, which a machine only gets when it asks for one of them. */
  later: Uint8Array
  settings: string
  /** How much of the run's time is already over. */
  spentMs: number
}
