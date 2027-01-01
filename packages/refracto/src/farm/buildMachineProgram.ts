import { readFile, writeFile } from "node:fs/promises"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import { build } from "vite"

const ENTRIES = {
  machine: new URL("machine.ts", import.meta.url),
  // The pool starts it from a file beside its own.
  comparisonThread: new URL("../engine/comparisonThread.ts", import.meta.url)
}

/** Puts the program for a farm's machines in a few files that need nothing but Node and the farm's image. */
export async function buildMachineProgram(entries: Record<string, URL> = ENTRIES): Promise<Record<string, string>> {
  const result = await build({
    configFile: false,
    logLevel: "warn",
    // The image has the smaller of Playwright's two packages. They are the same, except that this one comes without a browser.
    resolve: {
      alias: {
        playwright: "playwright-core",
        "./webpDecoder.ts": fileURLToPath(new URL("webpDecoder.ts", import.meta.url))
      }
    },
    ssr: { noExternal: true },
    build: {
      ssr: true,
      write: false,
      minify: false,
      target: "node24",
      rolldownOptions: {
        input: Object.fromEntries(Object.entries(entries).map(([name, file]) => [name, fileURLToPath(file)])),
        // Only the computer that starts a run describes axe's rules.
        external: ["playwright-core", "axe-core"],
        output: { entryFileNames: "[name].mjs", chunkFileNames: "[name].mjs" }
      }
    }
  })

  const outputs = Array.isArray(result) ? result : [result]
  const files = outputs.flatMap((output) => ("output" in output ? output.output : []))
  const axe = await readFile(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8")

  return {
    "axe.js": axe,
    ...Object.fromEntries(files.flatMap((file) => (file.type === "chunk" ? [[file.fileName, file.code]] : [])))
  }
}

// Each release does this once, because the published package comes without the source: `node buildMachineProgram.ts <file>`
if (import.meta.main && process.argv[2]) {
  await writeFile(process.argv[2], JSON.stringify(await buildMachineProgram()))
}
