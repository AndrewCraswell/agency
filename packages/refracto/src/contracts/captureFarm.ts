import type { BlobStore } from "./blobStore.ts"

/**
 * Many machines somewhere else that capture a run together. A farm only moves files and text. What the machines do is in
 * the program that each run brings along, so a farm works with every version of Refracto.
 */
export interface CaptureFarm {
  name: string
  /** Where its machines find approved pictures, and save new ones. */
  images: Required<BlobStore>
  /** Asks for machines. They get ready on their own, so ask as early as possible, such as before the Storybook is built. */
  open(request: FarmRequest): Promise<FarmSession>
}

export interface FarmRequest {
  /** Machines that wait can warm up with what this project sent for its last run. */
  project: string
  /** How long the run should take at most, from the finished Storybook to the last answer. */
  targetMs: number
  /** Never more than this many, even if the run then takes longer. The farm uses as few as it can. */
  machines: number
  /** Whether it is about only what changed since an earlier run, which is usually little. */
  isPartial: boolean
  /** The program that every machine runs, as the machines of this farm expect it. */
  program: Uint8Array
}

/** The machines of one run. */
export interface FarmSession {
  /** How many machines it starts with. The farm changes that when it knows the tasks, and when they take longer. */
  machines: number
  /** Resolves with what the first machine says about itself once it is ready. Rejects when no machine can start. */
  waitForMachine(): Promise<string>
  /**
   * Sends what every machine needs, so that they can get ready before there is work. The files in `later` can follow after
   * the tasks. If they can't be sent, reading the answers rejects.
   */
  prepare(run: FarmPreparation): Promise<void>
  /**
   * Shares the tasks between the machines, and returns each answer as soon as it is there, in any order. A farm can
   * remember how long each took and start with the longest. Until then, those belong at the start. A slow machine's task
   * can be done twice, but only its first answer comes back. Resolves as soon as the farm has the tasks. Reading the answers
   * rejects when a task can't be done.
   */
  share(tasks: readonly FarmTask[]): Promise<AsyncIterable<string>>
  /** Stops every machine that still runs. */
  close(): Promise<void>
}

export interface FarmTask {
  /** Stays the same from run to run. */
  name: string
  text: string
}

/** Files that a machine only gets when it asks for one of them. */
export interface LaterFiles {
  /** The same for the same content, so that nobody has to send them twice. */
  name: string
  pack(this: void): Promise<Uint8Array>
}

export interface FarmPreparation {
  files: Uint8Array
  later: LaterFiles
  settings: string
  /** How much of the run's time is already over. */
  spentMs: number
}
