import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { localFiles } from "../adapters/localFiles.ts"
import { runCommand } from "../cli/processes.ts"
import type { RunRecord, StoryResult, VisualResult } from "../contracts/runRecord.ts"
import { contrast, createResult, createRun } from "./results.ts"
import { createTemporaryFolder } from "./temporaryFolder.ts"

const main = fileURLToPath(new URL("../cli/main.ts", import.meta.url))

/** Creates a project with a finished run, and runs commands in it the way a person would. */
export async function createRunProject(run?: RunRecord) {
  const directory = await createTemporaryFolder()
  await writeFile(path.join(directory, "package.json"), `{ "name": "shop" }`)
  await mkdir(path.join(directory, ".refracto"))
  const records = localFiles({
    baselines: path.join(directory, ".refracto", "baselines"),
    runs: path.join(directory, ".refracto", "runs")
  })

  if (run) {
    await records.saveRun(run)
  }

  return {
    directory,
    refracto: (...args: string[]) => runCommand("node", [main, "--cwd", directory, ...args], directory),
    async readBaselines() {
      const { project, branch, commit, environment } = createRun([])

      return (await records.loadBaselines({ project, branch, commit, environment }))?.entries
    }
  }
}

export function newStory(
  storyId: string,
  previous: Extract<VisualResult, { status: "new" }>["previous"] = null
): StoryResult {
  return createResult({
    key: `${storyId}/default`,
    storyId,
    baseline: null,
    outcome: {
      status: "captured",
      visual: { status: "new", image: `image-of-${storyId}`, previous },
      accessibility: {
        status: "checked",
        reused: false,
        strict: false,
        accepted: {},
        violations: [{ ...contrast, isNew: true }]
      }
    }
  })
}

/** A run after a browser upgrade, where one story looks the same as before and two look different. */
export function upgradedRun(): RunRecord {
  const run = createRun([
    newStory("different", differentBy(9)),
    newStory("same", { image: "old", comparison: { status: "same" } }),
    newStory("very-different", differentBy(90))
  ])

  return { ...run, previousEnvironment: { ...run.environment, id: "windows-old", browserVersion: "151" } }
}

function differentBy(differentPixels: number): Extract<VisualResult, { status: "new" }>["previous"] {
  return {
    image: "old",
    comparison: { status: "different", differentPixels, totalPixels: 100, sizeChanged: false, diffImage: "diff" }
  }
}
