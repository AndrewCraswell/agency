import { rm } from "node:fs/promises"
import { runCommand } from "./processes.ts"

const ATTEMPTS = 3

export interface ArtifactRequest {
  repository: string
  workflowRun: number
  /** An artifact's name, or a pattern with `*`. With a pattern, each artifact gets a folder of its own. */
  name: string
  folder: string
}

/** Downloads what another workflow saved. The GitHub CLI unpacks it and reads the token from `GITHUB_TOKEN`. */
export async function downloadArtifact({ repository, workflowRun, name, folder }: ArtifactRequest): Promise<void> {
  const selection = [name.includes("*") ? "--pattern" : "--name", name]
  const args = ["run", "download", String(workflowRun), "--repo", repository, ...selection, "--dir", folder]

  for (let attempt = 1; ; attempt += 1) {
    await rm(folder, { recursive: true, force: true })
    const { code, output } = await runCommand("gh", args, process.cwd())

    if (code === 0) {
      return
    }

    if (attempt === ATTEMPTS) {
      throw new Error(`GitHub didn't hand over ${name}.\n${output}`)
    }
  }
}
