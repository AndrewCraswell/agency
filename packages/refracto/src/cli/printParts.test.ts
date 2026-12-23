import { writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it, vi } from "vitest"
import { createFakeStorybook } from "../fixtures/fakeStorybook.ts"
import { createRunProject } from "../fixtures/runProject.ts"

// Each command starts a new Node process, which takes seconds on a busy machine.
vi.setConfig({ testTimeout: 30_000 })

it("counts every story in every mode when it divides a run", async () => {
  const stories = Object.fromEntries(Array.from({ length: 300 }, (_value, index) => [`story-${index}`, ""]))
  const storybook = await createFakeStorybook(stories)
  const project = await createRunProject()
  const viewport = { width: 100, height: 100 }

  expect((await project.refracto("parts", "--build-dir", storybook)).output).toBe('["1/1"]\n')

  await writeFile(
    path.join(project.directory, "refracto.config.mjs"),
    `export default { modes: ${JSON.stringify({ light: { viewport }, dark: { viewport, colorScheme: "dark" } })} }`
  )

  expect((await project.refracto("parts", "--build-dir", storybook)).output).toBe('["1/4","2/4","3/4","4/4"]\n')
})
