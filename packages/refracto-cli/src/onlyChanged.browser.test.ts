import { access, writeFile } from "node:fs/promises"
import path from "node:path"
import { createFakeModuleStorybook } from "@better-apps/refracto/fixtures/fakeModuleStorybook"
import { createFakeStorybook, createFakeViteStorybook } from "@better-apps/refracto/fixtures/fakeStorybook"
import { expect, it } from "vite-plus/test"
import { createRunProject } from "./fixtures/runProject.ts"

const heading = (text: string) => `root.innerHTML = "<h1>${text}</h1>"`
const stories = { button: heading("Button"), card: heading("Card"), menu: heading("Menu") }

/** Stands in for the container, which is always the same. Fonts don't change on this computer during a test. */
const CONFIG = `import { localRunner } from ${JSON.stringify(new URL("../../refracto/src/adapters/localRunner.ts", import.meta.url).href)}
const runner = localRunner()

export default {
  runner: { ...runner, open: async (request) => ({ ...(await runner.open(request)), rendererId: "container" }) }
}
`

it(
  "captures only what can have changed since the last run that captured everything",
  { timeout: 240_000 },
  async () => {
    const project = await createRunProject()
    await writeFile(path.join(project.directory, "refracto.config.ts"), CONFIG)

    const capture = async (changes: Partial<typeof stories>, ...flags: string[]) =>
      project.refracto("run", "--build-dir", await createFakeViteStorybook({ ...stories, ...changes }), ...flags)

    const first = await capture({}, "--only-changed")

    expect(first.output).toContain("Capturing every story, because no earlier run")
    expect(first.output).toContain("3 results: 3 new.")
    await project.refracto("approve", "--all")

    const second = await capture({ card: heading("Bigger card") }, "--only-changed")

    expect(second.output).toContain("Taking 1 screenshot ")
    expect(second.output).toContain("3 results: 2 unchanged, 1 changed.")
    expect(second.output).toContain("2 results come from")
    expect(second.code).toBe(1)

    // The one before left stories out, so this still compares with the first.
    const third = await capture({}, "--only-changed")

    expect(third.output).toContain("nothing to capture")
    expect(third.output).toContain("3 results: 3 unchanged.")
    expect(third.code).toBe(0)

    await writeFile(path.join(project.directory, ".refracto", "cache", "captures.json"), "damaged")

    expect((await capture({}, "--only-changed")).output).toContain("Taking 3 screenshots")
    // Without the flag, a run captures everything.
    expect((await capture({})).output).toContain("Taking 3 screenshots")
    await access(path.join(project.directory, ".refracto", "cache", "captures.json"))
  }
)

it("captures only what can have changed in a build from webpack or Rspack", { timeout: 240_000 }, async () => {
  const project = await createRunProject()
  await writeFile(path.join(project.directory, "refracto.config.ts"), CONFIG)

  const withModules = {
    ...stories,
    button: `root.innerHTML = load("./src/heading.js")`,
    card: `root.innerHTML = "<h1>" + load("./src/label.js") + "</h1>"`
  }

  const capture = async (label: string, color: string) => {
    const build = await createFakeModuleStorybook(withModules, {
      modules: {
        "./src/heading.js": `module.exports="<h1>Button</h1>"`,
        "./src/label.js": `module.exports="${label}"`
      },
      styles: { menu: `h1{color:${color}}` }
    })

    return (await project.refracto("run", "--only-changed", "--build-dir", build)).output
  }

  expect(await capture("Card", "red")).toContain("3 results: 3 new.")
  await project.refracto("approve", "--all")

  // Both modules are in the same file.
  const afterLabel = await capture("Bigger card", "red")

  expect(afterLabel).toContain("Taking 1 screenshot ")
  expect(afterLabel).toContain("3 results: 2 unchanged, 1 changed.")

  const afterStyle = await capture("Card", "blue")

  expect(afterStyle).toContain("Taking 1 screenshot ")
  expect(afterStyle).toContain("3 results: 2 unchanged, 1 changed.")
})

it("captures every story of a build that it can't read, and says why", { timeout: 120_000 }, async () => {
  const project = await createRunProject()
  await writeFile(path.join(project.directory, "refracto.config.ts"), CONFIG)
  const build = await createFakeStorybook(stories)

  await project.refracto("run", "--build-dir", build)
  await project.refracto("approve", "--all")
  const { code, output } = await project.refracto("run", "--build-dir", build, "--only-changed")

  expect(output).toContain(
    "Capturing every story, because Refracto doesn’t recognize the finished files of this Storybook."
  )
  expect(output).toContain("3 results: 3 unchanged.")
  expect(code).toBe(0)
})

it(
  "captures every story with this computer's own browser, because its fonts can change",
  { timeout: 120_000 },
  async () => {
    const project = await createRunProject()
    const build = await createFakeViteStorybook(stories)
    await project.refracto("run", "--build-dir", build)
    await project.refracto("approve", "--all")
    const { output } = await project.refracto("run", "--build-dir", build, "--only-changed")

    expect(output).toContain("Capturing every story, because only a container")
    expect(output).toContain("Taking 3 screenshots")
  }
)
