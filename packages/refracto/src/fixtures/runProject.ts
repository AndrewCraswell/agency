import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { localFiles } from "../adapters/localFiles.ts"
import { runCommand } from "../cli/processes.ts"
import type { BaselineEntry } from "../contracts/baselines.ts"
import type { ImageComparison, RunRecord, StoryResult } from "../contracts/runRecord.ts"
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

  const { project, branch, commit, environment } = createRun([])
  const scope = { project, branch, commit, environment }

  if (run) {
    await records.saveRun(run)
  }

  return {
    directory,
    refracto: (...args: string[]) => runCommand("node", [main, "--cwd", directory, ...args], directory),
    loadLatestRun: () => records.loadRun(),
    readBaselines: async () => (await records.loadBaselines(scope))?.entries,
    saveBaselines: (entries: Record<string, BaselineEntry>) =>
      records.updateBaselines(
        scope,
        Object.entries(entries).map(([key, to]) => ({ key, from: null, to }))
      )
  }
}

/** A story with no approved image here. A `comparison` means that Chromium 151 has one. */
export function newStory(storyId: string, comparison?: ImageComparison): StoryResult {
  const environment = { ...createRun([]).environment, id: "windows-old", browserVersion: "151" }

  return createResult({
    key: `${storyId}/default`,
    storyId,
    baseline: null,
    outcome: {
      status: "captured",
      content: null,
      visual: {
        status: "new",
        image: `image-of-${storyId}`,
        previous: comparison ? { environment, image: "old", comparison } : null
      },
      accessibility: {
        status: "checked",
        reused: false,
        strict: false,
        violations: [{ ...contrast, isNew: true }]
      }
    }
  })
}

/** The same new story, but its two captures disagreed. */
export function unstable(result: StoryResult): StoryResult {
  const { outcome } = result

  if (outcome.status !== "captured" || outcome.visual.status !== "new") {
    throw new Error("Only a new story can be marked here.")
  }

  return { ...result, outcome: { ...outcome, visual: { ...outcome.visual, unstable: true } } }
}

/** A run after a browser upgrade, where one story looks the same as before and two look different. */
export function upgradedRun(): RunRecord {
  return createRun([
    newStory("different", differentBy(9)),
    newStory("same", { status: "same" }),
    newStory("very-different", differentBy(90))
  ])
}

function differentBy(differentPixels: number): ImageComparison {
  return { status: "different", differentPixels, totalPixels: 100, sizeChanged: false, areas: [], diffImage: "diff" }
}
