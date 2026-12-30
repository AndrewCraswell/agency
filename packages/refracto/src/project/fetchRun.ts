import { rm } from "node:fs/promises"
import path from "node:path"
import { localFolder } from "../adapters/localFolder.ts"
import type { BlobStore } from "../contracts/blobStore.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { joinRun } from "../slicedRun.ts"
import { DATA_DIR, ignoreLocalData } from "./dataDir.ts"
import { downloadArtifact, nameInArtifacts } from "./downloadArtifact.ts"
import { joinOnDisk } from "./joinedRun.ts"
import { collectImages, hasAllParts, openParts, partsDirectory } from "./partFiles.ts"
import { readProjectFolder } from "./processes.ts"
import { describeUnfinishedRun, findPullRequestRun, type AskGithub } from "./pullRequestRun.ts"

interface Github {
  ask?: AskGithub
  download?: typeof downloadArtifact
}

interface FetchedRun {
  run: RunRecord
  /** Where its pictures are until `readRun` ends. */
  blobs: BlobStore
  /** Where to copy the ones that someone wants to look at. */
  folder: string
}

/**
 * Gets the newest run of a pull request from GitHub, and returns what `readRun` makes of it.
 *
 * The run stays out of the list of runs. It would be the latest one there, and `refracto approve` would then approve the
 * pictures of someone else's branch.
 */
export async function fetchRun<Result>(
  pullRequest: number,
  readRun: (fetched: FetchedRun) => Promise<Result>,
  { ask, download = downloadArtifact }: Github = {}
): Promise<Result> {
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
      throw describeUnfinishedRun(pullRequest)
    }

    // A part can come from a stranger's fork, so GitHub says which change this is.
    const parts = await openParts(downloads)
    await collectImages(downloads, blobs)
    const run = await joinRun(await joinOnDisk(downloads, parts, { branch, commit }))

    return await readRun({ run, blobs, folder })
  } finally {
    await rm(downloads, { recursive: true, force: true })
  }
}
