import path from "node:path"
import type { Reporter } from "../contracts/reporter.ts"
import { writeFileSafely } from "./files.ts"

/** Writes the summary and every result to `report.json`. */
export function json(): Reporter {
  return {
    name: "JSON",
    async write(run, summary, outputDir) {
      const file = path.join(outputDir, "report.json")
      await writeFileSafely(file, `${JSON.stringify({ summary, ...run }, null, 2)}\n`)

      return file
    }
  }
}
