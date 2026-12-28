import { readdir, readFile, rm, writeFile } from "node:fs/promises"
import path from "node:path"
import { createFakeStorybook } from "@better-apps/refracto/fixtures/fakeStorybook"
import { expect, it } from "vite-plus/test"
import { createRunProject } from "./fixtures/runProject.ts"

const faint = (text: string) => `root.innerHTML = '<p style="color: #ccc">${text}</p>'`
const heading = (text: string) => `root.innerHTML = "<h1>${text}</h1>"`

/** Makes the current baselines look as if an older Chromium had captured them. */
async function upgradeChromium(baselines: string): Promise<void> {
  const [file] = await readdir(baselines)
  const manifest = JSON.parse(await readFile(path.join(baselines, file!), "utf8"))
  const environment = { ...manifest.environment, id: "windows-older", browserVersion: "100.0" }
  await writeFile(path.join(baselines, "windows-older.json"), JSON.stringify({ ...manifest, environment }))
  await rm(path.join(baselines, file!))
}

it(
  "keeps comparing with the old browser until every story is approved in the new one",
  { timeout: 240_000 },
  async () => {
    const project = await createRunProject()
    const baselines = path.join(project.directory, ".refracto", "baselines")

    const capture = async (stories: Record<string, string>) =>
      project.refracto("run", "--build-dir", await createFakeStorybook(stories))

    const readApproved = async () => {
      const file = (await readdir(baselines)).find((name) => name !== "windows-older.json")

      return JSON.parse(await readFile(path.join(baselines, file!), "utf8")).entries
    }

    await capture({ same: heading("Same"), edited: heading("Before"), faint: faint("Before") })
    await project.refracto("approve", "--all")
    await project.refracto("ignore", "--all", "--reason", "Fix is planned")
    await upgradeChromium(baselines)

    const after = { same: heading("Same"), edited: heading("After"), faint: faint("After") }
    const first = await capture(after)

    expect(first.output).toContain("Chromium changed from 100.0 to")
    expect(first.output).toContain("1 story looks the same as before. 2 stories look different.")
    expect(first.code).toBe(1)
    expect((await project.refracto("approve", "--all")).output).toContain("2 stories look different")
    expect(Object.keys(await readApproved())).toEqual(["same/default"])

    // The new browser has baselines now, and the project has a story that the old one never saw.
    const second = await capture({ ...after, added: heading("Added") })

    expect(second.output).toContain("Chromium changed from 100.0 to")
    expect(second.output).toContain("0 stories look the same as before. 2 stories look different.")
    expect(second.output).not.toContain("color-contrast")
    expect(second.code).toBe(1)

    const { output } = await project.refracto("approve", "--all")

    expect(output).toContain("Approved 1 image.")
    expect(output).toContain("2 stories look different")
    expect(Object.keys(await readApproved())).toEqual(["added/default", "same/default"])

    await project.refracto("approve", "edited", "faint")
    const last = await capture({ ...after, added: heading("Added") })

    expect(last.output).not.toContain("Chromium changed")
    expect(last.output).toContain("4 unchanged")
    expect(last.output.trimEnd()).toMatch(/Total time: \d+\.\d seconds\.$/)
    expect(last.code).toBe(0)
  }
)
