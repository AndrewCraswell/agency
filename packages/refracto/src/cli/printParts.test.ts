import { writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it, vi } from "vite-plus/test"
import { identifySettings } from "../engine/captureSettings.ts"
import { fingerprintStories } from "../engine/finishedFiles/fingerprintStories.ts"
import { saveCaptures } from "../engine/storySelection.ts"
import { createFakeStorybook, createFakeViteStorybook } from "../fixtures/fakeStorybook.ts"
import { NOTHING_LOADED } from "../fixtures/nothingLoaded.ts"
import { createResult, createRun } from "../fixtures/results.ts"
import { createRunProject } from "../fixtures/runProject.ts"
import { hashBytes } from "../hash.ts"
import { writeCaptures } from "./capturesFile.ts"

// Each command starts a new Node process, which takes seconds on a busy machine.
vi.setConfig({ testTimeout: 30_000 })

it("counts every story in every mode when it divides a run", async () => {
  const stories = Object.fromEntries(Array.from({ length: 300 }, (_value, index) => [`story-${index}`, ""]))
  const storybook = await createFakeStorybook(stories)
  const project = await createRunProject()
  const viewport = { width: 100, height: 100 }

  expect((await project.refracto("ci", "parts", "--build-dir", storybook)).output).toBe('["1/1"]\n')

  await writeFile(
    path.join(project.directory, "refracto.config.mjs"),
    `export default { modes: ${JSON.stringify({ light: { viewport }, dark: { viewport, colorScheme: "dark" } })} }`
  )

  expect((await project.refracto("ci", "parts", "--build-dir", storybook)).output).toBe('["1/4","2/4","3/4","4/4"]\n')
})

it("counts only the stories that a run with the same flag would capture", async () => {
  const stories = (text: string) =>
    Object.fromEntries(Array.from({ length: 500 }, (_value, index) => [`story-${index}`, index < 10 ? text : ""]))

  const before = await createFakeViteStorybook(stories("before"))
  const after = await createFakeViteStorybook(stories("after"))
  const project = await createRunProject()
  const image = hashBytes("image")
  const keys = Object.keys(stories("")).map((id) => `${id}/default`)
  await project.saveBaselines(Object.fromEntries(keys.map((key) => [key, { image, violations: {} }])))

  const captures = saveCaptures({
    run: createRun(
      keys.map((key) =>
        createResult({
          key,
          storyId: key.split("/")[0]!,
          outcome: {
            status: "captured",
            visual: { status: "unchanged", image, unstable: false },
            accessibility: { status: "off" },
            content: null
          }
        })
      )
    ),
    conditions: {
      settings: await identifySettings({ accessibility: true, stabilizers: {}, timeoutMs: 30_000 }),
      environment: createRun([]).environment,
      rendererId: "image-1"
    },
    fingerprints: (await fingerprintStories(before)).fingerprints,
    requestedFiles: new Map(),
    traces: new Map(keys.map((key) => [key, NOTHING_LOADED]))
  })

  await writeCaptures(path.join(project.directory, ".refracto"), captures!)

  expect((await project.refracto("ci", "parts", "--build-dir", after)).output).toBe('["1/4","2/4","3/4","4/4"]\n')
  expect((await project.refracto("ci", "parts", "--build-dir", after, "--only-changed")).output).toBe('["1/1"]\n')
  expect(
    (await project.refracto("ci", "parts", "--build-dir", after, "--only-changed", "--no-accessibility")).output
  ).toBe('["1/4","2/4","3/4","4/4"]\n')
})
