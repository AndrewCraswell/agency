import { readFile } from "node:fs/promises"
import { promisify } from "node:util"
import { zstdCompress } from "node:zlib"
import type { BrowserName } from "../contracts/captureRunner.ts"

/** Beside this file in the published package. In this repository, the program is built when a run needs it. */
const FINISHED_PROGRAM = new URL("machineProgram.json", import.meta.url)

/**
 * Returns the program that a farm's machines run: files by name, as compressed JSON. A machine starts with `machine.mjs`.
 */
export async function readMachineProgram(browsers: readonly BrowserName[] = ["chromium"]): Promise<Uint8Array> {
  const files: Record<string, string> = import.meta.url.endsWith(".ts")
    ? await (await import("./buildMachineProgram.ts")).buildMachineProgram()
    : JSON.parse(await readFile(FINISHED_PROGRAM, "utf8"))

  // Machines can launch the requested browsers while the project is still building Storybook.
  return promisify(zstdCompress)(JSON.stringify({ ...files, "browsers.json": JSON.stringify(browsers) }))
}
