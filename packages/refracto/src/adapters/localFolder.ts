import { readFile } from "node:fs/promises"
import path from "node:path"
import type { BlobStore } from "../contracts/blobStore.ts"
import { isMissing, writeFileOnce } from "./files.ts"

/** Keeps images in a folder on this machine. */
export function localFolder(directory = ".refracto/images"): BlobStore {
  const fileFor = (hash: string) => path.join(directory, hash.slice(0, 2), `${hash}.png`)

  return {
    name: "local folder",
    async read(hash) {
      try {
        return await readFile(fileFor(hash))
      } catch (error) {
        if (isMissing(error)) {
          return null
        }

        throw error
      }
    },
    write: (hash, bytes) => writeFileOnce(fileFor(hash), bytes)
  }
}
