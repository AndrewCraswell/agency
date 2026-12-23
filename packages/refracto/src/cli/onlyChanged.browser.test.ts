import { access, writeFile } from "node:fs/promises"
import path from "node:path"
import { expect, it } from "vitest"
import { createFakeViteStorybook } from "../fixtures/fakeStorybook.ts"
import { createRunProject } from "../fixtures/runProject.ts"

const heading = (text: string) => `root.innerHTML = "<h1>${text}</h1>"`
const stories = { button: heading("Button"), card: heading("Card"), menu: heading("Menu") }

it(
  "captures only what can have changed since the last run that captured everything",
  { timeout: 240_000 },
  async () => {
    const project = await createRunProject()
    const capture = async (changes: Partial<typeof stories>, ...flags: string[]) =>
      project.refracto("run", "--build-dir", await createFakeViteStorybook({ ...stories, ...changes }), ...flags)

    const first = await capture({}, "--only-changed")

    expect(first.output).toContain("Capturing every story, because no earlier run")
    expect(first.output).toContain("3 results: 3 new.")
    await project.refracto("accept", "--all")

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
