import { writeFile } from "node:fs/promises"
import path from "node:path"
import { localFolder } from "@better-apps/refracto/adapters/localFolder"
import { captureKey, parseKey } from "@better-apps/refracto/contracts/captureMode"
import { identifySettings } from "@better-apps/refracto/engine/captureSettings"
import { fingerprintStories } from "@better-apps/refracto/engine/finishedFiles/fingerprintStories"
import { writeDifference } from "@better-apps/refracto/engine/pngFiles"
import { saveCaptures } from "@better-apps/refracto/engine/storySelection"
import { createFakeStorybook, createFakeViteStorybook } from "@better-apps/refracto/fixtures/fakeStorybook"
import { NOTHING_LOADED } from "@better-apps/refracto/fixtures/nothingLoaded"
import { createResult, createRun } from "@better-apps/refracto/fixtures/results"
import { hashBytes } from "@better-apps/refracto/hash"
import { loadConfig } from "@better-apps/refracto/project"
import { writeCaptures } from "@better-apps/refracto/project/capturesFile"
import { expect, it, vi } from "vite-plus/test"
import { createRunProject } from "./fixtures/runProject.ts"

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
  const picture = writeDifference({ width: 1, height: 1, data: Buffer.alloc(4) }, [255, 0, 0])
  const image = hashBytes(picture)
  const { modes } = await loadConfig(project.directory)
  const mode = Object.keys(modes)[0]!
  const keys = Object.keys(stories("")).map((id) => captureKey(id, mode))
  await project.saveBaselines(Object.fromEntries(keys.map((key) => [key, { image, violations: {} }])))

  const captures = saveCaptures({
    tables: { stories: new Map(), requestedFiles: new Map(), externalAnswers: new Map() },
    run: {
      commit: "abc",
      modes,
      results: keys.map((key) =>
        createResult({
          key,
          ...parseKey(key),
          outcome: {
            status: "captured",
            visual: { status: "unchanged", image, unstable: false },
            accessibility: { status: "off" },
            content: null
          }
        })
      )
    },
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
  // A merge can restore the verified manifest before it has any approved pictures.
  expect((await project.refracto("ci", "parts", "--build-dir", after, "--only-changed")).output).toBe(
    '["1/4","2/4","3/4","4/4"]\n'
  )

  await localFolder(path.join(project.directory, ".refracto", "images")).write(image, picture)
  expect((await project.refracto("ci", "parts", "--build-dir", after, "--only-changed")).output).toBe('["1/1"]\n')
  expect(
    (await project.refracto("ci", "parts", "--build-dir", after, "--only-changed", "--no-accessibility")).output
  ).toBe('["1/4","2/4","3/4","4/4"]\n')
})
