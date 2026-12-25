import { readFile } from "node:fs/promises"
import { promisify } from "node:util"
import { zstdCompress } from "node:zlib"

/** Beside this file in the published package. In this repository, the program is built when a run needs it. */
const FINISHED_PROGRAM = new URL("machineProgram.json", import.meta.url)

/**
 * Returns the program that a farm's machines run: files by name, as compressed JSON. A machine starts with `machine.mjs`.
 */
export async function readMachineProgram(): Promise<Uint8Array> {
  const files = import.meta.url.endsWith(".ts")
    ? JSON.stringify(await (await import("./buildMachineProgram.ts")).buildMachineProgram())
    : await readFile(FINISHED_PROGRAM)

  return promisify(zstdCompress)(files)
}
