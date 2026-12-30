import { readdir, readFile, rename, writeFile } from "node:fs/promises"
import path from "node:path"
import { createFakeStorybook } from "@better-apps/refracto/fixtures/fakeStorybook"
import { expect, it } from "vite-plus/test"
import { createRunProject } from "./fixtures/runProject.ts"

const faint = (text: string) => `root.innerHTML = '<p style="color: #ccc">${text}</p>'`
const heading = (text: string) => `root.innerHTML = "<h1>${text}</h1>"`

/** Makes the current baselines look as if an older Chromium had captured them. */
async function upgradeChromium(baselines: string): Promise<void> {
  const [current] = await readdir(baselines)
  const older = path.join(baselines, "windows-older")
  await rename(path.join(baselines, current!), older)

  for (const name of await readdir(older)) {
    const file = path.join(older, name)
    const manifest = JSON.parse(await readFile(file, "utf8"))
    const environment = { ...manifest.environment, id: "windows-older", browserVersion: "100.0" }
    await writeFile(file, JSON.stringify({ ...manifest, environment }))
  }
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
      const current = (await readdir(baselines)).find((name) => name !== "windows-older")

      return (await readdir(path.join(baselines, current!))).toSorted()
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
    expect(await readApproved()).toEqual(["same.json"])

    // The new browser has baselines now, and the project has a story that the old one never saw.
    const second = await capture({ ...after, added: heading("Added") })

    expect(second.output).toContain("Chromium changed from 100.0 to")
    expect(second.output).toContain("0 stories look the same as before. 2 stories look different.")
    expect(second.output).not.toContain("color-contrast")
    expect(second.code).toBe(1)

    const { output } = await project.refracto("approve", "--all")

    expect(output).toContain("Approved 1 image.")
    expect(output).toContain("2 stories look different")
    expect(await readApproved()).toEqual(["added.json", "same.json"])

    await project.refracto("approve", "edited", "faint")
    const last = await capture({ ...after, added: heading("Added") })

    expect(last.output).not.toContain("Chromium changed")
    expect(last.output).toContain("4 unchanged")
    expect(last.output.trimEnd()).toMatch(/Total time: \d+\.\d seconds\.$/)
    expect(last.code).toBe(0)
  }
)
