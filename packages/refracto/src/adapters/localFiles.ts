import { readdir, readFile, stat } from "node:fs/promises"
import path from "node:path"
import type { BaselineManifest } from "../contracts/baselines.ts"
import type { RecordStore } from "../contracts/recordStore.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { isIncluded } from "../runFilter.ts"
import { fileExists, isMissing, withFileLock, writeFileSafely } from "./files.ts"
import { changeManifest, formatManifest, parseManifest, pickPreviousManifests } from "./manifests.ts"

/**
 * Keeps one project's baselines and runs in folders on this machine. It ignores the branch and commit, because the
 * baselines are committed to git. Whoever saves an approval checks first that the run's branch is the one checked out.
 */
export function localFiles(directories: { baselines?: string; runs?: string } = {}): RecordStore {
  const { baselines = ".refracto/baselines", runs = ".refracto/runs" } = directories
  const manifestFile = (environmentId: string) => path.join(baselines, `${environmentId}.json`)
  const runFile = (id: string) => path.join(runs, id, "run.json")
  /** Runs that were read before, because a list of large runs takes seconds to read from disk. */
  const known = new Map<string, { changedAt: number; run: RunRecord }>()

  async function readRun(id: string): Promise<RunRecord | null> {
    const file = runFile(id)

    const changedAt = await stat(file).then(
      ({ mtimeMs }) => mtimeMs,
      () => null
    )

    const earlier = known.get(id)

    if (earlier && earlier.changedAt === changedAt) {
      return earlier.run
    }

    const content = changedAt === null ? null : await readOptional(file)

    if (changedAt === null || content === null) {
      return null
    }

    const run: RunRecord = JSON.parse(content)
    known.set(id, { changedAt, run })

    return run
  }

  async function writeRun(run: RunRecord): Promise<void> {
    await writeFileSafely(runFile(run.id), `${JSON.stringify(run, null, 2)}\n`)
    known.delete(run.id)
  }

  const listRunIds = async () => (await listFolder(runs)).toSorted().toReversed()

  async function readManifest(file: string): Promise<BaselineManifest | null> {
    const content = await readOptional(file)

    return content === null ? null : parseManifest(content, file)
  }

  async function readManifests(): Promise<BaselineManifest[]> {
    const files = await listFolder(baselines)

    const manifests = await Promise.all(
      files.filter((file) => file.endsWith(".json")).map((file) => readManifest(path.join(baselines, file)))
    )

    return manifests.filter((manifest) => manifest !== null)
  }

  return {
    name: "local files",
    saveRun: writeRun,
    async updateRun(id, change) {
      const file = runFile(id)

      // A lock would create the run's folder.
      if (!(await fileExists(file))) {
        throw new Error("This run isn’t on this computer any more.")
      }

      return withFileLock(file, async () => {
        const changed = await change(JSON.parse(await readFile(file, "utf8")))
        await writeRun(changed)

        return changed
      })
    },
    async loadRun(id) {
      const latest = id ?? (await listRunIds())[0]

      return latest ? readRun(latest) : null
    },
    async listRuns(limit, { after, before, branch, pullRequest } = {}) {
      const ids = (await listRunIds()).filter(
        (id) => (before === undefined || id < before) && (after === undefined || id > after)
      )

      if (branch === undefined && pullRequest === undefined) {
        const found = await Promise.all(ids.slice(0, limit).map(readRun))

        return found.filter((run) => run !== null)
      }

      const found: RunRecord[] = []

      for (const id of ids) {
        const run = await readRun(id)

        if (run && isIncluded(run, { branch, pullRequest })) {
          found.push(run)
        }

        if (found.length === limit) {
          break
        }
      }

      return found
    },
    async findNewestRun(branch) {
      for (const id of await listRunIds()) {
        const run = await readRun(id)

        if (run?.branch === branch && !run.onlyStories) {
          return run
        }
      }

      return null
    },
    loadBaselines: ({ environment }) => readManifest(manifestFile(environment.id)),
    findPreviousBaselines: async ({ environment }) => pickPreviousManifests(await readManifests(), environment),
    async updateBaselines(scope, changes) {
      if (changes.length === 0) {
        return null
      }

      const file = manifestFile(scope.environment.id)

      await withFileLock(file, async () => {
        await writeFileSafely(
          file,
          formatManifest(changeManifest(await readManifest(file), scope.environment, changes))
        )
      })

      return null
    }
  }
}

async function readOptional(file: string): Promise<string | null> {
  try {
    return await readFile(file, "utf8")
  } catch (error) {
    if (isMissing(error)) {
      return null
    }

    throw error
  }
}

async function listFolder(directory: string): Promise<string[]> {
  try {
    return await readdir(directory)
  } catch (error) {
    if (isMissing(error)) {
      return []
    }

    throw error
  }
}
