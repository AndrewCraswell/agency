import { readdir, readFile } from "node:fs/promises"
import path from "node:path"
import type { ObjectStore, StoredObject } from "../contracts/objectStore.ts"
import { hashBytes } from "../hash.ts"
import { fileExists, isMissing, withFileLock, writeFileSafely } from "./files.ts"

/** Keeps files in a folder on this machine, the way that a bucket in the cloud does. It only lists whole folders. */
export function localObjects(directory: string): ObjectStore {
  const fileFor = (key: string) => path.join(directory, key)

  async function read(key: string): Promise<StoredObject | null> {
    try {
      const bytes = await readFile(fileFor(key))

      return { bytes, version: hashBytes(bytes) }
    } catch (error) {
      if (isMissing(error)) {
        return null
      }

      throw error
    }
  }

  return {
    name: "local files",
    has: (key) => fileExists(fileFor(key)),
    read,
    async write(key, bytes, { replaces }) {
      const file = fileFor(key)

      if (replaces === undefined) {
        await writeFileSafely(file, bytes)

        return true
      }

      return withFileLock(file, async () => {
        if ((await read(key))?.version !== replaces) {
          return false
        }

        await writeFileSafely(file, bytes)

        return true
      })
    },
    async list(prefix, limit, after = "") {
      const names = await listNames(fileFor(prefix))

      const keys = names
        .map((name) => prefix + name)
        .filter((key) => key > after)
        .toSorted()
        .slice(0, limit)

      const found = await Promise.all(keys.map(async (key) => ({ key, version: (await read(key))?.version })))

      return found.flatMap(({ key, version }) => (version === undefined ? [] : [{ key, version }]))
    }
  }
}

/** Leaves out the files that are only there while someone writes another one. */
async function listNames(folder: string): Promise<string[]> {
  try {
    const entries = await readdir(folder, { withFileTypes: true })

    return entries.flatMap((entry) => (entry.isFile() && !/\.(?:lock|tmp)$/.test(entry.name) ? [entry.name] : []))
  } catch (error) {
    if (isMissing(error)) {
      return []
    }

    throw error
  }
}
