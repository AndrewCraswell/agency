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
  machines: number
  /** The program that every machine runs, as the machines of this farm expect it. */
  program: Uint8Array
}

/** The machines of one run. */
export interface FarmSession {
  /** How many machines were asked for. */
  machines: number
  /** Resolves with what the first machine says about itself once it is ready. Rejects when no machine can start. */
  waitForMachine(): Promise<string>
  /** Sends what every machine needs, so that they can get ready before there is work. */
  prepare(run: FarmPreparation): Promise<void>
  /**
   * Shares the tasks between the machines, and returns each answer as soon as it is there, in any order. The tasks that
   * take longest belong at the start. A slow machine's task can be done twice, but only its first answer comes back.
   * Rejects when a task can't be done.
   */
  share(tasks: readonly string[]): AsyncIterable<string>
  /** Stops every machine that still runs. */
  close(): Promise<void>
}

export interface FarmPreparation {
  files: Uint8Array
  settings: string
}
