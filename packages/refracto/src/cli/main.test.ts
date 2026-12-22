import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { expect, it } from "vitest"
import { localFiles } from "../adapters/localFiles.ts"
import type { RunRecord, StoryResult, VisualResult } from "../contracts/runRecord.ts"
import { contrast, createResult, createRun } from "../fixtures/results.ts"
import { createTemporaryFolder } from "../fixtures/temporaryFolder.ts"
import { runCommand } from "./processes.ts"

const main = fileURLToPath(new URL("main.ts", import.meta.url))

/** Creates a project with a finished run, and runs commands in it the way a person would. */
async function createProject(run?: RunRecord) {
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
    refracto: (...args: string[]) => runCommand("node", [main, "--cwd", directory, ...args], directory),
    async readBaselines() {
      const { project, branch, commit, environment } = createRun([])

      return (await records.loadBaselines({ project, branch, commit, environment }))?.entries
    }
  }
}

function newStory(storyId: string, previous: Extract<VisualResult, { status: "new" }>["previous"] = null): StoryResult {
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

it("accepts images and violations separately", async () => {
  const project = await createProject(createRun([newStory("button"), newStory("card")]))
  const images = await project.refracto("accept", "button")

  expect(images.code).toBe(0)
  expect(images.output).toContain("Accepted 1 image.")
  expect(images.output).toContain("1 story has new accessibility violations")
  expect(await project.readBaselines()).toEqual({ "button/default": { image: "image-of-button", violations: {} } })

  await project.refracto("accept", "--violations", "button/default")

  expect(await project.readBaselines()).toEqual({
    "button/default": { image: "image-of-button", violations: { "color-contrast": 2 } }
  })
})

it("won't accept every story after a browser upgrade when some look different", async () => {
  const same = { image: "old", comparison: { status: "same" as const } }
  const different = {
    image: "old",
    comparison: {
      status: "different" as const,
      differentPixels: 9,
      totalPixels: 100,
      sizeChanged: false,
      diffImage: "diff"
    }
  }
  const run = createRun([newStory("same", same), newStory("different", different)])
  const project = await createProject({
    ...run,
    previousEnvironment: { ...run.environment, id: "windows-old", browserVersion: "151" }
  })
  const { output } = await project.refracto("accept", "--all")

  expect(output).toContain("1 story looks different")
  expect(Object.keys((await project.readBaselines()) ?? {})).toEqual(["same/default"])
})

it.each([
  ["no story and no --all", ["accept"], "Name the stories"],
  ["a story that isn't in the run", ["reject", "typo"], "no story named typo"],
  ["an unknown option", ["run", "--fast"], "unknown option"],
  ["a worker count that isn't a number", ["run", "--workers", "many"], "whole number"],
  ["a review without a terminal", ["review"], "interactive terminal"]
])("exits with 2 for %s", async (_name, args, message) => {
  const project = await createProject(createRun([newStory("button")]))
  const { code, output } = await project.refracto(...args)

  expect(output).toContain(message)
  expect(code).toBe(2)
})

it("exits with 2 when there is no run to decide on, and with 0 for help", async () => {
  const project = await createProject()

  expect(await project.refracto("accept", "--all")).toMatchObject({ code: 2 })
  expect(await project.refracto("--help")).toMatchObject({ code: 0 })
})
