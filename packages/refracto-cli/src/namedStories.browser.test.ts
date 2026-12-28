import { access, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { localFiles } from "@better-apps/refracto/adapters/localFiles"
import { createFakeViteStorybook } from "@better-apps/refracto/fixtures/fakeStorybook"
import { expect, it, onTestFinished, vi } from "vite-plus/test"
import { createRunProject } from "./fixtures/runProject.ts"

const heading = (text: string) => `root.innerHTML = "<h1>${text}</h1>"`
const stories = { "button--primary": heading("Button"), "card--wide": heading("Card"), "menu--open": heading("Menu") }

/** Stands in for the container, so that a later run could start from what an earlier one captured. */
const CONFIG = `import { localRunner } from ${JSON.stringify(new URL("../../refracto/src/adapters/localRunner.ts", import.meta.url).href)}
const runner = localRunner()
const viewport = { width: 400, height: 300 }

export default {
  modes: { light: { viewport }, dark: { viewport, colorScheme: "dark" } },
  runner: { ...runner, open: async (request) => ({ ...(await runner.open(request)), rendererId: "container" }) }
}
`

it("captures only the named stories, and leaves everything else as it was", { timeout: 240_000 }, async () => {
  // GitHub runs this test, too, and a run there has to be about every story.
  vi.stubEnv("GITHUB_ACTIONS", undefined)
  onTestFinished(() => void vi.unstubAllEnvs())
  const project = await createRunProject()
  await writeFile(path.join(project.directory, "refracto.config.ts"), CONFIG)
  const folder = path.join(project.directory, ".refracto")
  const records = localFiles({ baselines: path.join(folder, "baselines"), runs: path.join(folder, "runs") })
  const readCaptures = () => readFile(path.join(folder, "cache", "captures.json"), "utf8")

  const readBaselines = async () => {
    const latest = await records.loadRun()

    return latest && (await records.loadBaselines(latest))?.entries
  }

  const readStatus = async () => {
    const { output } = await project.refracto("status", "--json")

    // Node can print a warning about colors first.
    return output.slice(output.indexOf("{\n"))
  }

  await project.refracto("run", "--build-dir", await createFakeViteStorybook(stories))
  await project.refracto("approve", "--all")
  const [captures, approved] = [await readCaptures(), await readBaselines()]

  // The menu is gone and the button changed, which nobody asks about.
  const build = await createFakeViteStorybook({
    "button--primary": heading("Bigger button"),
    "card--wide": heading("Bigger card"),
    "list--long": heading("List")
  })

  const run = (...names: string[]) => project.refracto("run", ...names, "--build-dir", build)
  const changed = await run("card--wide/dark")

  expect(changed.output).toContain("Taking 1 screenshot ")
  expect(changed.output).toContain("1 result: 1 changed.")
  expect(changed.output).toContain("only about the stories you named")
  expect(changed.code).toBe(1)
  expect(JSON.parse(await readStatus())).toMatchObject({
    onlyStories: ["card--wide/dark"],
    passed: null,
    left: 1,
    stories: [{ id: "card--wide", mode: "dark", status: ["changed"] }]
  })

  await project.refracto("approve", "--all")
  const accepted = await readBaselines()

  expect(Object.keys(approved ?? {})).toHaveLength(6)
  expect(accepted?.["card--wide/dark"]).not.toEqual(approved?.["card--wide/dark"])
  expect({ ...accepted, "card--wide/dark": null }).toEqual({ ...approved, "card--wide/dark": null })

  const passing = await run("card--wide/dark", "--json")

  expect(passing.output).toContain("Nothing to review in these stories.")
  expect(passing.output).toContain('"passed": null')
  expect(passing.code).toBe(0)

  const after = expect.stringMatching(/card--wide\/dark\/after\.png$/)

  expect(JSON.parse(await readStatus())).toMatchObject({
    onlyStories: ["card--wide/dark"],
    passed: null,
    left: 0,
    stories: [{ id: "card--wide", mode: "dark", status: [], share: 0, after, difference: null }]
  })

  const latest = await records.loadRun()
  await access(path.join(folder, "runs", latest?.id ?? "", "images", "card--wide", "dark", "after.png"))

  const unknown = await run("card-wide", "list--long")

  expect(unknown.output).toContain("no story to capture named card-wide. Did you mean card--wide?")
  expect(unknown.code).toBe(2)
  // The next run with --only-changed still starts from the one that captured everything.
  expect(await readCaptures()).toBe(captures)
})
