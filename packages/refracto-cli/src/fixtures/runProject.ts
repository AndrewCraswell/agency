import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { localFiles } from "@better-apps/refracto/adapters/localFiles"
import type { BaselineEntry } from "@better-apps/refracto/contracts/baselines"
import type { RunRecord } from "@better-apps/refracto/contracts/runRecord"
import { createRun } from "@better-apps/refracto/fixtures/results"
import { createTemporaryFolder } from "@better-apps/refracto/fixtures/temporaryFolder"
import { runCommand } from "@better-apps/refracto/project/processes"

const main = fileURLToPath(new URL("../main.ts", import.meta.url))

/** Creates a project with a finished run, and runs commands in it the way a person would. */
export async function createRunProject(run?: RunRecord) {
  const directory = await createTemporaryFolder()
  await writeFile(path.join(directory, "package.json"), `{ "name": "shop" }`)
  await mkdir(path.join(directory, ".refracto"))

  const records = localFiles({
    baselines: path.join(directory, ".refracto", "baselines"),
    runs: path.join(directory, ".refracto", "runs")
  })

  const { project, branch, commit, environment } = createRun([])
  const scope = { project, branch, commit, environment }

  if (run) {
    await records.saveRun(run)
  }

  return {
    directory,
    refracto: (...args: string[]) => runCommand("node", [main, "--cwd", directory, ...args], directory),
    loadLatestRun: () => records.loadRun(),
    readBaselines: async () => (await records.loadBaselines(scope))?.entries,
    saveBaselines: (entries: Record<string, BaselineEntry>) =>
      records.updateBaselines(
        scope,
        Object.entries(entries).map(([key, to]) => ({ key, from: null, to }))
      )
  }
}
