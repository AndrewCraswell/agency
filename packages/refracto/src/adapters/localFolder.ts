import { readFile } from "node:fs/promises"
import path from "node:path"
import type { BlobStore, ImageStore } from "../contracts/blobStore.ts"
import { fileExists, isMissing, writeFileOnce } from "./files.ts"

/** Keeps images in a folder on this machine. */
export function localFolder(directory = ".refracto/images"): ImageStore {
  return { name: "local folder", ...filesIn(directory, "png"), previews: filesIn(directory, "webp") }
}

function filesIn(directory: string, extension: string): Required<Pick<BlobStore, "has" | "read" | "write">> {
  const fileFor = (hash: string) => path.join(directory, hash.slice(0, 2), `${hash}.${extension}`)

  return {
    has: (hash) => fileExists(fileFor(hash)),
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
