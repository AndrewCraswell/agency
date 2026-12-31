import { mkdtemp, writeFile } from "node:fs/promises"
import { registerHooks } from "node:module"
import { tmpdir } from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { zstdDecompressSync } from "node:zlib"

/*
 * The only file of Refracto in a farm's image. It gets the program that the run brings along, and starts it.
 */

const { REFRACTO_FARM: address = "http://farm.refracto", REFRACTO_PROGRAM: name } = process.env

async function downloadProgram() {
  const response = await fetch(new URL(`/objects/files/${name}`, address))

  if (!response.ok) {
    throw new Error(`The farm has no program for this run. It answered with ${response.status}.`)
  }

  return JSON.parse(zstdDecompressSync(Buffer.from(await response.arrayBuffer())).toString("utf8"))
}

// Playwright comes with the image, next to this file.
const driver = "playwright-core"

registerHooks({
  resolve: (specifier, context, next) =>
    next(specifier, specifier.startsWith(driver) ? { ...context, parentURL: import.meta.url } : context)
})

// Load the driver from the image while the run's program is in flight.
const [files, directory] = await Promise.all([
  downloadProgram(),
  mkdtemp(path.join(tmpdir(), "refracto-")),
  import(driver)
])

await Promise.all(Object.entries(files).map(([file, content]) => writeFile(path.join(directory, file), content)))

await import(pathToFileURL(path.join(directory, "machine.mjs")).href)
