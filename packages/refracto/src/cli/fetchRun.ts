import { rm } from "node:fs/promises"
import path from "node:path"
import { localFolder } from "../adapters/localFolder.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { joinParts } from "../engine/runParts.ts"
import { DATA_DIR } from "./dataDir.ts"
import { downloadArtifact, nameInArtifacts } from "./downloadArtifact.ts"
import { collectParts, hasAllParts, partsDirectory } from "./partFiles.ts"
import { readProjectFolder } from "./processes.ts"
import { describeUnfinishedRun, findPullRequestRun, type AskGithub } from "./pullRequestRun.ts"
import { ignoreLocalData } from "./runCommand.ts"
import { reportFetchedRun, type StatusFlags } from "./status.ts"

export interface Github {
  ask?: AskGithub
  download?: typeof downloadArtifact
}

/**
 * Gets the newest run of a pull request from GitHub, and says how it stands. Returns the exit code.
 *
 * The run stays out of the list of runs. It would be the latest one there, and `refracto accept` would then approve the
 * pictures of someone else's branch.
 */
export async function fetchRun(
  pullRequest: number,
  flags: StatusFlags,
  { ask, download = downloadArtifact }: Github = {}
): Promise<number> {
  const project = nameInArtifacts(await readProjectFolder(process.cwd()))
  const { branch, commit, ...source } = await findPullRequestRun(pullRequest, `refracto-part-0-of-${project}`, ask)
  await ignoreLocalData()

  const folder = path.posix.join(DATA_DIR, "cache", `pull-request-${pullRequest}`)
  const downloads = `${folder}.download`
  const blobs = localFolder(path.join(downloads, "images"))
  // Pictures from an earlier commit would otherwise stay.
  await Promise.all([folder, downloads].map((name) => rm(name, { recursive: true, force: true })))

  try {
    await download({
      repository: source.repository,
      workflowRun: source.workflowRun,
      name: `refracto-part-*-of-${project}`,
      folder: partsDirectory(downloads)
    })

    if (!source.isFinished && !(await hasAllParts(downloads))) {
      throw new Error(describeUnfinishedRun(pullRequest))
    }

    // A part can come from a stranger's fork, so GitHub says which change this is.
    const run: RunRecord = { ...joinParts(await collectParts(downloads, blobs)), branch, commit }

    return await reportFetchedRun(run, { blobs, folder }, flags)
  } finally {
    await rm(downloads, { recursive: true, force: true })
  }
}
