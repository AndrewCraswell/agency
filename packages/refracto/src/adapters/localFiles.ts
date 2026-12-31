import { readdir, readFile, rm, stat } from "node:fs/promises"
import path from "node:path"
import { limitAsync, pick } from "es-toolkit"
import { collect } from "../collect.ts"
import type { BaselineManifest } from "../contracts/baselines.ts"
import type { RecordStore } from "../contracts/recordStore.ts"
import {
  type ChangedFile,
  changeBrowserFiles,
  readBrowserBaselines,
  joinManifests,
  nameComponentFiles
} from "./componentFiles.ts"
import { isMissing, withFileLock, writeFileSafely } from "./files.ts"
import { localObjects } from "./localObjects.ts"
import { parseManifest, pickPreviousManifests } from "./manifests.ts"
import { runsIn } from "./objectStorage.ts"

/** A system lets a program have about a thousand files open, and a project can have more components. */
const FILES_AT_ONCE = 64

/**
 * Keeps one project's baselines and runs in folders on this machine. It ignores the branch and commit, because the
 * baselines are committed to git. Whoever saves an approval checks first that the run's branch is the one checked out.
 */
export function localFiles(directories: { baselines?: string; runs?: string } = {}): RecordStore {
  const { baselines = ".refracto/baselines", runs = ".refracto/runs" } = directories
  const saved = runsIn(localObjects(runs))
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

  return {
    ...pick(saved, ["name", "openRun", "openRuns", "loadRun", "saveRun"]),
    async updateRun(id, change) {
      if (!(await saved.openRun(id))) {
        throw new Error("This run isn’t on this computer any more.")
      }

      // Two approvals would otherwise wait for each other in turns, because each one also changes the baselines.
      return withFileLock(path.join(runs, "changing", id), () => saved.updateRun(id, change))
    },
    loadBaselines: ({ environment }, keys) => readBrowserBaselines(environment, (id) => readManifest(id, keys)),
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

      await withFileLock(baselines, async () => {
        const change = changeBrowserFiles(environment, (id) => ({
          list: () => listFolder(path.join(baselines, id)),
          read: (names) => Promise.all(names.map((name) => readText(path.join(baselines, id, name))))
        }))

        await writeBaselines(baselines, await change(changes))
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
