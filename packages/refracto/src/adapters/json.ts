import path from "node:path"
import type { Reporter, RunSummary } from "../contracts/reporter.ts"
import type { SlicedRun } from "../contracts/slicedRun.ts"
import { headOf, readSlices } from "../slicedRun.ts"
import { writeFileSafely } from "./files.ts"

/** Where the results belong. A line break inside of a text looks different, so this can't be part of one. */
const NO_RESULTS = '\n  "results": []'

/** Writes the summary and every result to `report.json`. */
export function json(): Reporter {
  return {
    name: "JSON",
    async write(run, summary, outputDir) {
      const file = path.join(outputDir, "report.json")
      await writeFileSafely(file, formatReport(run, summary))

      return file
    }
  }
}

async function* formatReport(run: SlicedRun, summary: RunSummary): AsyncGenerator<string, void> {
  const [start, end] = JSON.stringify({ summary, ...headOf(run) }, null, 2).split(NO_RESULTS)
  let isEmpty = true
  yield `${start}\n  "results": [`

  for await (const [{ results }] of readSlices(run)) {
    const texts = results.map((result) => `\n    ${JSON.stringify(result, null, 2).replaceAll("\n", "\n    ")}`)

    if (texts.length > 0) {
      yield `${isEmpty ? "" : ","}${texts.join()}`
      isEmpty = false
    }
  }

  yield `${isEmpty ? "" : "\n  "}]${end}\n`
}
