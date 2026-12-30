import { readdir, readFile, rm, stat } from "node:fs/promises"
import path from "node:path"
import { limitAsync } from "es-toolkit"
import { collect } from "../collect.ts"
import type { BaselineManifest } from "../contracts/baselines.ts"
import type { RecordStore } from "../contracts/recordStore.ts"
import type { RunRecord } from "../contracts/runRecord.ts"
import { isIncluded } from "../runFilter.ts"
import { joinRun, openWhole, sliceRun } from "../slicedRun.ts"
import { type ChangedFile, changeComponentFiles, joinManifests, nameComponentFiles } from "./componentFiles.ts"
import { fileExists, isMissing, withFileLock, writeFileSafely } from "./files.ts"
import { parseManifest, pickPreviousManifests } from "./manifests.ts"

/** A system lets a program have about a thousand files open, and a project can have more components. */
const FILES_AT_ONCE = 64

/**
 * Keeps one project's baselines and runs in folders on this machine. It ignores the branch and commit, because the
 * baselines are committed to git. Whoever saves an approval checks first that the run's branch is the one checked out.
 */
export function localFiles(directories: { baselines?: string; runs?: string } = {}): RecordStore {
  const { baselines = ".refracto/baselines", runs = ".refracto/runs" } = directories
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
  const readText = limitAsync(readOptional, FILES_AT_ONCE)

  /** Reads what one environment has for these keys, or everything without them. */
  async function readManifest(environmentId: string, keys?: readonly string[]): Promise<BaselineManifest | null> {
    const folder = path.join(baselines, environmentId)

    const names = keys
      ? nameComponentFiles(keys)
      : (await listFolder(folder)).filter((name) => name.endsWith(".json")).toSorted()

    const manifests = await Promise.all(
      names.map(async (name) => {
        const file = path.join(folder, name)
        const content = await readText(file)

        return content === null ? null : parseManifest(content, file)
      })
    )

    return joinManifests(manifests.filter((manifest) => manifest !== null))
  }

  async function writeBaselines(folder: string, files: readonly ChangedFile[]): Promise<void> {
    const write = limitAsync(async (name: string, content: string | null) => {
      const file = path.join(folder, name)
      await (content === null ? rm(file, { force: true }) : writeFileSafely(file, content))
    }, FILES_AT_ONCE)

    const written = await Promise.allSettled(files.map(({ name, after }) => write(name, after)))
    const failed = written.find((result) => result.status === "rejected")

    if (failed) {
      // Another program can have one of the files open. Half of an approval would be worse than none.
      await Promise.allSettled(files.map(({ name, before }) => write(name, before)))
      throw failed.reason
    }
  }

  const reading: Pick<RecordStore, "listRuns" | "loadRun"> = {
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
    }
  }

  return {
    name: "local files",
    ...reading,
    ...openWhole(reading),
    saveRun: writeRun,
    async updateRun(id, change) {
      const file = runFile(id)

      // A lock would create the run's folder.
      if (!(await fileExists(file))) {
        throw new Error("This run isn’t on this computer any more.")
      }

      return withFileLock(file, async () => {
        const changed = await joinRun(await change(sliceRun(JSON.parse(await readFile(file, "utf8")))))
        await writeRun(changed)

        return sliceRun(changed)
      })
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
    loadBaselines: ({ environment }, keys) => readManifest(environment.id, keys),
    async findPreviousBaselines({ environment }, keys) {
      const others = (await listFolders(baselines)).filter((name) => name !== environment.id)
      const manifests = await Promise.all(others.map((name) => readManifest(name, keys)))

      return pickPreviousManifests(
        manifests.filter((manifest) => manifest !== null),
        environment
      )
    },
    async updateBaselines({ environment }, approved) {
      const changes = await collect(approved)

      if (changes.length === 0) {
        return null
      }

      const folder = path.join(baselines, environment.id)

      await withFileLock(folder, async () => {
        const change = changeComponentFiles(environment, {
          list: () => listFolder(folder),
          read: (names) => Promise.all(names.map((name) => readText(path.join(folder, name))))
        })

        await writeBaselines(folder, await change(changes))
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

async function listFolders(directory: string): Promise<string[]> {
  const names = await listFolder(directory)
  const found = await Promise.all(names.map((name) => stat(path.join(directory, name)).catch(() => null)))

  return names.filter((_, index) => found[index]?.isDirectory())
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
